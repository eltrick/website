import express from 'express';
import bodyParser from 'body-parser';
import cookieParser from 'cookie-parser';
import { existsSync, readFile, readFileSync } from 'fs';
import { join, extname, dirname } from 'path';
import { fileURLToPath } from 'node:url';

import { hashInput, diversifyKeccakKey, setCookie, tryGetCookie, tryDestroyCookie } from './secure.js';
import { private_route } from './private.js';

import ftc from 'file-type-checker';
const { detectFile } = ftc;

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
    '.ico': 'image/x-icon',
    '.txt': 'text/plain'
};

export const httpStatuses = {
    404: "Not Found",
    403: "Forbidden",
    500: "Internal Server Error"
};

const __dirname = dirname(fileURLToPath(import.meta.url));

export const cost = 13;
export const bitlen = 256;
const expectedHash = process.env.HASH;

const defaultExtension = 'application/octet-stream';

const hexRequirement = /^[0-9a-f]+$/i;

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
private_route(app);

export const handleStatus = (res, statusCode) => {
    tryReadAndServeFile(join("interpages", `${statusCode.toString()}.html`), res, statusCode);
}

export const handleForbidden = (res) => {
    handleStatus(res, 403);
}

export const handleNotFound = (res) => {
    handleStatus(res, 404);
}

export const handleServerError = (res) => {
    handleStatus(res, 500);
}

const handleWrongChecksum = (res) => {
    tryDestroyCookie(res, 'checksum');
    handleForbidden(res);
}

export const getDataPath = (location) => {
    return join(__dirname, '..', 'data', location === '/' ? 'index.html' : location);
}

export const isFileExist = (location) => {
    return existsSync(getDataPath(location));
}

export const tryReadFileSync = (location) => {
    const filePath = getDataPath(location);

    const rVal = {
        status: -1,
        content: ""
    };

    try {
        rVal.content = readFileSync(filePath);
        rVal.status = 200;
    } catch (err) {
        if (err.code === 'ENOENT') {
            rVal.status = 404;
        } else if (err.code === 'EISDIR') {
            rVal.status = 403;
        } else {
            rVal.status = 500;
        }
    }

    return rVal;
}

export const setContentType = (res, filePath) => {
    const extension = extname(filePath).toLowerCase();

    const contentType = contentTypes[extension] || defaultExtension;
    res.set('Content-Type', contentType);
}

export const serveContent = (res, content, overrideExtension) => {
    let o = detectFile(content);
    setContentType(res, o !== undefined ? `a.${o.extension}` : `a.${overrideExtension}`);
    res.status(200).end(content, "utf-8");
}

export const tryReadAndServeFile = (location, res, overrideStatus = -1) => {
    const filePath = getDataPath(location);
    setContentType(res, filePath);

    readFile(filePath, (err, content) => {
        if (err) {
            res.set('Content-Type', 'text/html');
            if (err.code === 'ENOENT') {
                return handleNotFound(res);
            } else if (err.code === 'EISDIR') {
                return handleForbidden(res);
            } else {
                return handleServerError(res);
            }
        } else {
            return res.status(overrideStatus > 0 ? overrideStatus : 200).end(content, 'utf-8');
        }
    });
}

const handleNormal = (req, res) => {
    tryReadAndServeFile(req.url, res);
};

app.get("/interpages/:any", (req, res) => {
    handleForbidden(res);
});

app.get('/completed/:file', (req, res) => {
    const currentTimestamp = Date.now();
    const checksum = req.cookies.checksum;

    const { success, plaintext } = tryGetCookie(req, 'checksum', diversifyKeccakKey(expectedHash, 1, bitlen, cost));
    if (!success) {
        return handleWrongChecksum(res);
    }

    const [pwd, expiry] = plaintext.toString().split('.');
    if (hashInput(pwd.toUpperCase()) != expectedHash || Date.now() > parseInt(expiry)) {
        return handleWrongChecksum(res);
    }

    return handleNormal(req, res);
});

app.post('/check_answer', (req, res) => {
    const { password, action } = req.body;
    if (password === undefined || typeof(password) !== 'string' || action !== 'Submit') {
        return handleForbidden(res);
    }

    const inputHash = hashInput(password);
    if (inputHash !== expectedHash) {
        return handleForbidden(res);
    }

    const key = diversifyKeccakKey(expectedHash, 1, bitlen, cost);
    const plaintext = [password.toLowerCase(), (Date.now() + 14400000).toString()].join('.');
    const aad = Date.now().toString();

    setCookie(res, 'checksum', 14400000, plaintext, aad, key);
    res.redirect('/completed/index.html');
});

app.get('*foo', (req, res) => {
    handleNormal(req, res);
});

const PORT = process.env.PORT;
app.listen(PORT, () => {
    // console.log(Buffer.from([241, 172, 244, 205, 161, 194, 62, 123, 77, 9, 97, 161, 186, 41, 131, 238]).toString("hex"))
    console.log(`Server running on port ${PORT}`);
});
