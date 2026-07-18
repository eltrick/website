import { join, extname, dirname } from 'path';
import { handleNotFound, handleStatus, isFileExist, tryReadAndServeFile, tryReadFileSync, handleForbidden, handleServerError, getDataPath, serveContent, handleBadRequest } from './index.js';
import { utf8ToHex, hexStringToBuf, diversifyKeccakKey, tryGcmDecipher, gcmEncipher, hashInput, setCookie, tryGetCookie, tryDestroyCookie } from './secure.js';
import { randomBytes, randomUUID } from 'crypto';
import { fstat, readFileSync, writeFile } from 'fs';
import { COST, BITLEN, CONTEXT_CRYPT } from './enums.js';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { existsSync, mkdirSync, readdir, readFile, unlink, unlinkSync } from 'node:fs';
import { customLog } from './custom.js';
import { schedule } from 'node-cron';
import { basename } from 'node:path';

const HEADER = hexStringToBuf(utf8ToHex("ltrkE!"));
const OVERRIDE_HASH = process.env.OVERRIDE_HASH;

const COOKIE_NAME = 'override';
const ADDED_COST = 3;

const deleteKeyFolder = join("private", "deleteKey");
const outputFolder = join("private", "output");
const expiryStorageFolder = join("private", "expiry");

const __dirname = dirname(fileURLToPath(import.meta.url));
const uploadFolder = join(__dirname, '..', 'data', 'private');
const storage = multer.diskStorage({
    destination(req, file, cb) {
        cb(null, uploadFolder);
    },

    filename(req, file, cb) {
        const uniqueName = Date.now() + '-' + randomUUID();

        cb(null, uniqueName);
    }
});
const upload = multer({
    storage,
    limits: {
        fileSize: 128 * 1024 * 1024 // 128 MB
    }
});

const deserializeContent = (content) => {
    return {
        header: content.subarray(0, HEADER.length),
        iv: content.subarray(HEADER.length, HEADER.length + 16),
        tag: content.subarray(HEADER.length + 16, HEADER.length + 32),
        ciphertext: content.subarray(HEADER.length + 32)
    };
}

const separateContent = (data) => {
    const sep = data.indexOf(";");
    const filetype = data.slice(0, sep);
    const unpaddedContent = data.slice(sep + 1);

    return { plaintext: unpaddedContent, filetype: filetype };
}

const deserializeDeleteKeyFormat = (data) => {
    return {
        nonce: data.subarray(0, 16),
        hash: data.subarray(16)
    }
}

const privateIdDeleteKeyPath = (id) => {
    if (!existsSync(getDataPath(deleteKeyFolder))) {
        mkdirSync(getDataPath(deleteKeyFolder));
    }

    return join(deleteKeyFolder, id.toLowerCase());
}

const privateIdPath = (id) => {
    if (!existsSync(getDataPath(outputFolder))) {
        mkdirSync(getDataPath(outputFolder));
    }

    return join(outputFolder, id.toLowerCase());
}

const privateExpiryPath = (id) => {
    if (!existsSync(getDataPath(expiryStorageFolder))) {
        mkdirSync(getDataPath(expiryStorageFolder));
    }

    return join(expiryStorageFolder, id.toLowerCase());
}

const tryDecryptFile = (password, content) => {
    let rVal = {
        success: false,
        plaintext: undefined
    };
    
    const { header, iv, tag, ciphertext } = deserializeContent(content);
    if (header.compare(HEADER) != 0) {
        return rVal;
    }

    const key = diversifyKeccakKey(utf8ToHex(password), CONTEXT_CRYPT, BITLEN, COST);
    if (typeof(key) == "number") {
        return rVal;
    }
    
    return tryGcmDecipher(ciphertext, tag, "", key, iv);
}

const encryptFile = (password, content) => {
    let rVal = {
        success: false,
        ciphertext: undefined
    };

    const key = diversifyKeccakKey(utf8ToHex(password), CONTEXT_CRYPT, BITLEN, COST);
    if (typeof(key) == "number") {
        return rVal;
    }

    const iv = randomBytes(16);

    const { ciphertext, tag } = gcmEncipher(content, "", key, iv);

    rVal.ciphertext = Buffer.concat([HEADER, iv, tag, ciphertext]);
    rVal.success = true;

    return rVal;
}

const tryDecryptCached = (req, filename, content) => {
    const cookie = tryGetCookie(req, filename, filename.replaceAll("-", ""));
    if (cookie.success) {
        return tryDecryptFile(cookie.plaintext, content);
    }

    return {
        success: false,
        plaintext: undefined
    };
}

export const joinArr = (arr) => {
    let r = "";
    for (let i = 0; i < arr.length; i++) {
        r = join(r, arr[i]);
    }

    return r;
}

const checkOverride = (req) => {
    const { success, plaintext } = tryGetCookie(req, COOKIE_NAME, OVERRIDE_HASH, ADDED_COST);

    if (!success) {
        return false;
    }

    const [creationDate, header] = plaintext.toString().split('.');

    if (parseInt(creationDate) > Date.now() || Buffer.from(header).compare(HEADER) != 0) {
        return false;
    }

    return true;
}

export const privateRoute = (app) => {
    app.get("/interpages/:any", (req, res) => {
        if (!checkOverride(req)) {
            return handleForbidden(res);
        }

        return tryReadAndServeFile(req.url, res);
    });

    app.post("/override", (req, res) => {
        const { password } = req.body;

        if (hashInput(password) != OVERRIDE_HASH) {
            tryDestroyCookie(res, COOKIE_NAME);
            return handleForbidden(res);
        }

        const aad = "admin_override_enable";
        const plaintext = [Date.now().toString(), HEADER].join('.');
        setCookie(res, COOKIE_NAME, 7200000, plaintext, aad, OVERRIDE_HASH, ADDED_COST);

        return res.redirect("/private/override_success.html");
    });

    app.get("/override", (req, res) => {
        tryReadAndServeFile(join("interpages", "admin_override.html"), res);
    });

    app.get("/delete", (req, res) => {
        return tryReadAndServeFile(join("interpages", "delete_private.html"), res);
    })

    app.post("/delete", (req, res) => {
        const { fileId, deletePassword } = req.body;

        const rPath = privateIdPath(fileId);

        if (!isFileExist(rPath)) {
            return handleNotFound(res);
        }

        const deleteKeyfilePath = privateIdDeleteKeyPath(fileId);
        const hashFormatContent = deserializeDeleteKeyFormat(readFileSync(getDataPath(deleteKeyfilePath)));
        const deleteKeyNonce = hashFormatContent.nonce;
        const expectedDeleteKeyHash = hashFormatContent.hash;
        const calculatedDeleteKeyHash = hashInput(Buffer.concat([deleteKeyNonce, Buffer.from(deletePassword)]), null);

        if (!expectedDeleteKeyHash.equals(calculatedDeleteKeyHash)) {
            return handleForbidden(res);
        }

        const expiryPath = privateExpiryPath(fileId);
        if (isFileExist(expiryPath)) {
            unlink(getDataPath(expiryPath), (err) => {
                if (err) {
                    customLog(`Cannot delete expiry file ${expiryPath}`);
                    return handleServerError(res);
                }
            });
        }

        unlink(getDataPath(rPath), (err) => {
            if (err) {
                customLog(`Cannot delete data file ${rPath}`);
                return handleServerError(res);
            }
        });

        unlink(getDataPath(deleteKeyfilePath), (err) => {
            if (err) {
                customLog(`Cannot delete key file ${deleteKeyfilePath}`);
                return handleServerError(res);
            }
        });

        return res.redirect("/protect");
    })

    app.post("/protect", upload.single('file'), (req, res) => {
        const { password, deletePassword, expiry } = req.body;

        const file = req.file;
        
        if (!file) {
            return handleBadRequest(res);
        }

        const { status, content } = tryReadFileSync(join("private", file.filename));

        if (status != 200) {
            return handleStatus(res, status);
        }

        if (content.subarray(0, HEADER.length).equals(HEADER)) {
            return handleForbidden(res);
        }

        const paddedContent = extname(file.originalname) + ";" + content;

        const { success, ciphertext } = encryptFile(password, paddedContent);

        if (!success) {
            customLog(`Cannot encrypt file ${file.filename}`);
            return handleServerError(res);
        }

        let newFileId, newFileName;
        do {
            newFileId = randomUUID();
            newFileName = privateIdPath(newFileId);
        } while (isFileExist(newFileName));

        const newDeleteKeyfileName = privateIdDeleteKeyPath(newFileId);
        const deleteKeyNonce = randomBytes(16);
        const deleteKeyHash = hashInput(Buffer.concat([deleteKeyNonce, Buffer.from(deletePassword)]), null);

        if (expiry !== '') {
            const newExpiryFileName = privateExpiryPath(newFileId);

            const encryptedExpiry = encryptFile(newFileId, expiry);
            if (!encryptedExpiry.success) {
                customLog(`Cannot encrypt expiry for some reason.`);
                return handleServerError(res);
            }

            writeFile(getDataPath(newExpiryFileName), encryptedExpiry.ciphertext, (err) => {
                if (err) {
                    customLog(`Cannot write to expiry file ${newExpiryFileName}`);
                    return handleServerError(res);
                }
            });
        }

        writeFile(getDataPath(newDeleteKeyfileName), Buffer.concat([deleteKeyNonce, deleteKeyHash]), (err) => {
            if (err) {
                customLog(`Cannot write to new delete key file ${newDeleteKeyfileName}`);
                return handleServerError(res);
            }
        });

        writeFile(getDataPath(newFileName), ciphertext, (err) => {
            if (err) {
                customLog(`Cannot write to new data file ${newFileName}`);
                return handleServerError(res);
            }
        });

        unlink(file.path, (err) => {
            if (err) {
                customLog(`Cannot delete original file ${file.originalname}`);
            }
        });

        return res.redirect(`/private/${newFileId}`);
    });

    app.get("/protect", (req, res) => {
        return tryReadAndServeFile(join("interpages", "protect_private.html"), res);
    });

    app.get("/private/*wah/:filename", (req, res) => {
        if (!checkOverride(req)) {
            return res.redirect(`/private/${req.params.filename}`);
        }

        return tryReadAndServeFile(req.url, res);
    });

    app.post("/private/:filename", (req, res) => {
        const filename = req.params.filename;
        const relativePath = privateIdPath(filename);
        const { password } = req.body;

        if (password === undefined) {
            return handleForbidden(res);
        }

        if (!isFileExist(relativePath)) {
            return handleNotFound(res);
        }

        const { status, content } = tryReadFileSync(relativePath);

        if (status != 200) {
            return handleStatus(res, status);
        }
        
        const { success, plaintext } = tryDecryptFile(password, content);

        if (!success) {
            return handleForbidden(res);
        }
        
        const realContent = separateContent(plaintext);

        setCookie(res, filename, 5000, password, Date.now().toString(), filename.replaceAll("-", ""));

        return serveContent(res, realContent.plaintext, realContent.filetype);
    });

    app.get("/private/:filename", (req, res) => {
        const filename = req.params.filename;
        const locations = [join("private", filename), privateIdPath(filename)];
        const exists = locations.map(x => isFileExist(x));

        if (!exists[0] && !exists[1]) {
            return handleNotFound(res);
        }

        const canOverride = checkOverride(req);

        if (exists[0]) {
            if (!canOverride) {
                return handleForbidden(res);
            }

            const readFirst = tryReadFileSync(locations[0]);

            if (readFirst.status == 200) {
                return serveContent(res, readFirst.content);
            }
        }

        const readSecond = tryReadFileSync(locations[1]);
        if (readSecond.status != 200) {
            return handleStatus(res, readSecond.status);
        }

        if (readSecond.content.subarray(0, HEADER.length).compare(HEADER) != 0) {
            if (!canOverride) {
                return handleForbidden(res);
            }

            return serveContent(res, readSecond.content);
        }

        const cachedDecrypt = tryDecryptCached(req, filename, readSecond.content);
        if (cachedDecrypt.success) {
            return serveContent(res, cachedDecrypt.plaintext);
        }

        if (readSecond.status != 200) {
            return handleStatus(res, readSecond.status);
        }

        if (canOverride) {
            const cachedDecrypt = tryDecryptCached(req, filename, readSecond.content);

            if (cachedDecrypt.success) {
                return serveContent(res, cachedDecrypt.plaintext);
            }

            return serveContent(res, readSecond.content);
        }

        const finalDecrypt = tryDecryptFile('', readSecond.content);
        if (finalDecrypt.success) {
            const realContent = separateContent(finalDecrypt.plaintext);

            return serveContent(res, realContent.plaintext, realContent.filetype);
        }

        return tryReadAndServeFile(join("interpages", "view_private.html"), res);
    });

    app.get("/private/*path", (req, res) => {
        if (!checkOverride(req)) {
            return handleForbidden(res);
        }

        return tryReadAndServeFile(req.url, res);
    });

    schedule('* * * * *', async () => {
        const currentDate = new Date();

        readdir(getDataPath(expiryStorageFolder), (err1, files) => {
            if (err1) {
                customLog(`Cannot get files in expiry directory`);
                return;
            }

            if (files === undefined) {
                return;
            }

            files.forEach(expiryId => {
                readFile(getDataPath(privateExpiryPath(expiryId)), (err2, data) => {
                    if (err2) {
                        customLog(`Cannot read expiry file ${expiryId}`);
                        return;
                    }

                    const expiryPlain = tryDecryptFile(expiryId, data);
                    if (!expiryPlain.success) {
                        customLog(`Cannot decrypt expiry file ${expiryId}`);
                        return;
                    }

                    const expiryDate = new Date(expiryPlain.plaintext);
                    if (currentDate.getTime() >= expiryDate.getTime()) {
                        const encFilePath = privateIdPath(expiryId);
                        unlink(getDataPath(encFilePath), (err3) => {
                            if (err3) {
                                customLog(`Cannot delete encrypted file ${encFilePath}`);
                                return;
                            }
                        });

                        const deleteKeyPath = privateIdDeleteKeyPath(expiryId);
                        unlink(getDataPath(deleteKeyPath), (err3) => {
                            if (err3) {
                                customLog(`Cannot delete deletion key file ${deleteKeyPath}`);
                                return;
                            }
                        });

                        const expiryPath = privateExpiryPath(expiryId);
                        unlink(getDataPath(expiryPath), (err3) => {
                            if (err3) {
                                customLog(`Cannot delete expiry file ${expiryPath}`);
                                return;
                            }
                        });
                    }
                });
            });
        });
    });
}