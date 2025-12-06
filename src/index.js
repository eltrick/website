const express = require('express');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
const fs = require('fs');
const path = require('path');
const { createHash, createCipheriv, createDecipheriv, randomBytes } = require('node:crypto');
const { diversifyKeccakKey } = require('./secure.js');

const contentTypes = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.wav': 'audio/wav',
    '.mp4': 'video/mp4',
    '.woff': 'application/font-woff',
    '.ttf': 'application/font-ttf',
    '.eot': 'application/vnd.ms-fontobject',
    '.otf': 'application/font-otf',
    '.ico': 'image/x-icon'
};

const expectedHash = process.env.HASH;

const cost = 13;

const cipherMode = 'aes-256-gcm';
const defaultExtension = 'application/octet-stream';

const hexRequirement = /^[0-9a-f]+$/i;

const bufToString = (buf) => {
    return buf.toString('hex');
}

const app = express();

app.use(bodyParser.urlencoded({ extended: true }));
app.use(cookieParser());
app.use((req, res, next) => {
    if (req.secure) {
        res.setHeader('Strict-Transport-Security', 'max-age=300; includeSubDomains; preload');
    }
    next();
});
// require('./login.js')(app);

const handleForbidden = (res) => {
    res.status(403).set('Content-Type', 'text/html');
    res.end('<h1>403 Forbidden</h1>');
}

const handleWrongChecksum = (res) => {
    res.clearCookie('checksum');
    handleForbidden(res);
}

const handleNormal = (req, res) => {
    const filePath = path.join(__dirname, '..', 'data', req.url === '/' ? 'index.html' : decodeURIComponent(req.url));
    const extension = path.extname(filePath).toLowerCase();

    const contentType = contentTypes[extension] || defaultExtension;
    res.set('Content-Type', contentType);

    fs.readFile(filePath, (err, content) => {
        if (err) {
            if (err.code === 'ENOENT') {
                res.status(404).set('Content-Type', 'text/html');
                return res.end('<h1>404 Not Found</h1>');
            } else if (err.code === 'EISDIR') {
                res.status(403).set('Content-Type', 'text/html');
                return res.end('<h1>403 Forbidden</h1>');
            } else {
                res.status(500).set('Content-Type', 'text/html');
                return res.end('<h1>500 Internal Server Error</h1>');
            }
        } else {
            res.status(200);
            return res.end(content, 'utf-8');
        }
    });
};

app.get('/completed/:file', (req, res) => {
    const currentTimestamp = Date.now();
    const checksum = req.cookies.checksum;

    if (checksum === undefined || checksum === '') {
        return handleForbidden(res);
    }

    let data = checksum.split('/');
    let internalExpiry;
    try {
        internalExpiry = parseInt(data[0]);
    } catch (e) {
        return handleWrongChecksum(res);
    }

    if (currentTimestamp > internalExpiry || data.length < 3) {
        return handleWrongChecksum(res);
    }

    for (let i = 1; i < data.length; i++) {
        if (data[i].length % 2 !== 0 || !data[i].match(hexRequirement)) {
            return handleWrongChecksum(res);
        }
    }

    let divInput = internalExpiry.toString(16);
    divInput = divInput.padStart(divInput.length + divInput.length % 2, '0');

    const key = Buffer.from(diversifyKeccakKey(divInput, 1, 256, cost), 'hex');
    const iv = Buffer.from(data[1], 'hex');
    const ciphertext = Buffer.from(data[2], 'hex');
    const tag = Buffer.from(data[3], 'hex');

    const decipher = createDecipheriv(cipherMode, key, iv).setAuthTag(tag).setAAD(data[0], {
        encoding: 'utf-8'
    });
    const plaintext = decipher.update(ciphertext);

    try {
        decipher.final();

        const inputHash = createHash('SHA3-512').update(plaintext, 'utf-8').digest('hex');
        if (inputHash !== expectedHash) {
            return handleWrongChecksum(res);
        }

        handleNormal(req, res);
    } catch (err) {
        return handleWrongChecksum(res);
    }
});

app.post('/check_answer', (req, res) => {
    const { password, action } = req.body;
    if (password === undefined || typeof(password) !== 'string' || action !== 'Submit') {
        res.status(403).set('Content-Type', 'text/html');
        return res.end('<h1>403 Forbidden</h1>');
    }

    const inputHash = createHash('SHA3-512').update(password, 'utf-8').digest('hex');
    if (inputHash !== expectedHash) {
        res.status(403).set('Content-Type', 'text/html');
        return res.end('<h1>403 Forbidden</h1>');
    }

    const internalExpiry = (Date.now() + 14400000).toString();

    let divInput = parseInt(internalExpiry).toString(16);
    divInput = divInput.padStart(divInput.length + divInput.length % 2, '0');

    const key = Buffer.from(diversifyKeccakKey(divInput, 1, 256, cost), 'hex');
    const iv = randomBytes(16);

    const cipher = createCipheriv(cipherMode, key, iv).setAAD(internalExpiry, {
        encoding: 'utf-8'
    });
    const ciphertext = cipher.update(password, 'utf-8', 'hex');
    cipher.final();
    const tag = cipher.getAuthTag();

    res.cookie('checksum', internalExpiry + '/' + bufToString(iv) + '/' + ciphertext + '/' + bufToString(tag), {
        domain: '.eltrick.uk',
        secure: true,
        maxAge: 14400000,
        sameSite: 'strict'
    });
    res.redirect('/completed/index.html');
});

app.get('*foo', (req, res) => {
    handleNormal(req, res);
});

const PORT = process.env.PORT;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
