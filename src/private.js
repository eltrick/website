import { join } from 'path';
import { handleNotFound, handleStatus, isFileExist, tryReadAndServeFile, tryReadFileSync, cost, bitlen, handleForbidden, handleServerError, getDataPath, serveContent } from './index.js';
import { utf8ToHex, hexStringToBuf, diversifyKeccakKey, tryGcmDecipher, gcmEncipher, bufToHexString, hashInput, setCookie, tryGetCookie, tryDestroyCookie } from './secure.js';
import { randomBytes, randomUUID } from 'crypto';
import { writeFile } from 'fs';

const HEADER = "ltrkE!";
const OVERRIDE_HASH = process.env.OVERRIDE_HASH;

const COOKIE_NAME = 'override';
const ADDED_COST = 3;
const CONTEXT = 3;

const check_override = (req) => {
    const { success, plaintext } = tryGetCookie(req, COOKIE_NAME, diversifyKeccakKey(OVERRIDE_HASH, CONTEXT, bitlen, cost + ADDED_COST));

    if (!success) {
        return false;
    }

    const [creationDate, header] = plaintext.toString().split('.');

    if (parseInt(creationDate) > Date.now() || header !== HEADER) {
        return false;
    }

    return true;
}

export const private_route = (app) => {
    app.post("/override", (req, res) => {
        const { password } = req.body;

        if (hashInput(password) != OVERRIDE_HASH) {
            tryDestroyCookie(res, COOKIE_NAME);
            return handleForbidden(res);
        }

        const aad = "admin_override_enable";
        const plaintext = [Date.now().toString(), HEADER].join('.');
        setCookie(res, COOKIE_NAME, 7200000, plaintext, aad, diversifyKeccakKey(OVERRIDE_HASH, CONTEXT, bitlen, cost + ADDED_COST));

        return res.redirect("/private/override_success.html");
    });

    app.get("/override", (req, res) => {
        tryReadAndServeFile(join("interpages", "admin_override.html"), res);
    });

    app.post("/protect/:filename", (req, res) => {
        const fn = req.params.filename;
        const filename = join("private", fn);
        const { password } = req.body;

        if (password === undefined || password.length < 8) {
            return handleForbidden(res);
        }

        if (!isFileExist(filename)) {
            return handleNotFound(res);
        }

        const { status, content } = tryReadFileSync(filename);

        if (status != 200) {
            return handleStatus(res, status);
        }

        const format = content.toString().split('.');
        if (format[0] === HEADER) {
            return handleForbidden(res);
        }

        const key = hexStringToBuf(diversifyKeccakKey(utf8ToHex(password), 2, bitlen, cost));
        const iv = randomBytes(16);
        const plaintext = content;

        const { ciphertext, tag } = gcmEncipher(plaintext, "", key, iv);

        const out = [HEADER, bufToHexString(iv), bufToHexString(tag), bufToHexString(ciphertext)];
        let newFilename = "";
        do {
            newFilename = randomUUID();
        } while (isFileExist(join("private", newFilename)));

        writeFile(getDataPath(join("private", "output", newFilename)), out.join('.'), (err) => {
            if (err) {
                return handleServerError(res);
            }
        });

        return res.redirect(`/private/${newFilename}`);
    });

    app.get("/protect/:filename", (req, res) => {
        if (!isFileExist(join("private", req.params.filename))) {
            return handleNotFound(res);
        }

        return tryReadAndServeFile(join("interpages", "protect_private.html"), res);
    });

    app.get("/private/output/:filename", (req, res) => {
        if (check_override(req)) {
            return tryReadAndServeFile(req.url, res);
        }
        return res.redirect(`/private/${req.params.filename}`);
    })

    app.post("/private/:filename", (req, res) => {
        const filename = join("private", "output", req.params.filename);
        const { password } = req.body;

        if (password === undefined) {
            return handleForbidden(res);
        }

        if (!isFileExist(filename)) {
            return handleNotFound(res);
        }

        const { status, content } = tryReadFileSync(filename);

        if (status != 200) {
            return handleStatus(res, status);
        }
        
        const format = content.toString().split('.');

        if (format[0] !== HEADER) {
            return handleForbidden(res);
        }
        
        const k = diversifyKeccakKey(utf8ToHex(password), 2, bitlen, cost);
        if (typeof(k) == "number") {
            handleForbidden(res);
        }

        const key = hexStringToBuf(k);
        const iv = hexStringToBuf(format[1]);
        const tag = hexStringToBuf(format[2]);
        const ciphertext = hexStringToBuf(format[3]);

        const { success, plaintext } = tryGcmDecipher(ciphertext, tag, "", key, iv);

        if (!success) {
            return handleForbidden(res);
        }

        return serveContent(res, plaintext, "html");
    });

    app.get("/private/:filename", (req, res) => {
        const locations = [join("private", req.params.filename), join("private", "output", req.params.filename)];
        const exists = locations.map(x => isFileExist(x));

        if (!exists[0] && !exists[1]) {
            return handleNotFound(res);
        }

        if (exists[0]) {
            if (!check_override(req)) {
                return handleForbidden(res);
            }

            const { status, content } = tryReadFileSync(locations[0]);

            if (status == 200) {
                return serveContent(res, content, "html");
            }
        }

        const { status, content } = tryReadFileSync(locations[1]);
        if (status != 200) {
            return handleStatus(res, status);
        }

        if (content.toString().split('.')[0] != HEADER) {
            if (!check_override(req)) {
                return handleForbidden(res);
            }

            return serveContent(res, content, "html");
        }

        return tryReadAndServeFile(join("interpages", "view_private.html"), res);
    });
}