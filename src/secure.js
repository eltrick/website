import { createHash, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import jssha3 from 'js-sha3';
import { COST, BITLEN, CONTEXT_COOKIE } from './enums.js';

const { kmac256 } = jssha3;

const hexRequirement = /^[0-9a-f]*$/i;

const ALGO = "aes-256-gcm";

const KMAC_KEY = Buffer.from(process.env.KMAC_KEY, 'hex');
const KMAC_IDX = parseInt(process.env.KMAC_IDX, 'hex');

const validateInput = (divInput) => {
    return divInput.match(hexRequirement) && divInput.length % 2 === 0;
};

const pad = (num, size) => {
    return num.toString(16).padStart(size, '0');
};

export const utf8ToHex = (str) => {
    const encoder = new TextEncoder();
    const utf8Bytes = encoder.encode(str);
    return Array.from(utf8Bytes).map(b => pad(b)).join('');
}

export const bufToHexString = (buf) => {
    return buf.toString('hex');
}

export const hexStringToBuf = (str) => {
    return Buffer.from(str, 'hex');
}

export const diversifyKeccakKey = (divInput, context, bitlen, cost) => {
    if (divInput.length > 234 || !validateInput(divInput)) {
        return -1;
    }

    let preinput = divInput;
    let cmacInput = hexStringToBuf(pad(KMAC_IDX + context + 1) + "006B656363616B4B4446");

    const iter = Math.pow(2, cost);
    for (let _ = 0; _ < iter; _++) {
        preinput = kmac256(KMAC_KEY, preinput, bitlen, cmacInput);
    }

    return hexStringToBuf(preinput);
};

export const hashInput = (data, mode = 'hex') => {
    const engine = createHash('SHA3-512');

    if (typeof(data) == "string") {
        return engine.update(data, 'utf-8').digest(mode);
    } else {
        return engine.update(data).digest(mode);
    }
}

export const setCookie = (res, cookieName, maxAge, plaintext, aad, divInput, addedCost = 0) => {
    const key = diversifyKeccakKey(divInput, CONTEXT_COOKIE, BITLEN, COST + addedCost);
    if (typeof(key) == "number") {
        return;
    }

    const iv = randomBytes(16);

    const { ciphertext, tag } = gcmEncipher(plaintext, aad, key, iv);

    res.cookie(cookieName, [aad, bufToHexString(iv), bufToHexString(tag), bufToHexString(ciphertext)].join('.'), {
        domain: '.eltrick.uk',
        secure: true,
        maxAge: maxAge,
        sameSite: 'strict'
    });
}

export const tryDestroyCookie = (res, cookieName) => {
    res.clearCookie(cookieName, {
        domain: '.eltrick.uk',
        secure: true,
        sameSite: 'strict'
    })
}

export const tryGetCookie = (req, cookieName, divInput, addedCost = 0) => {
    const key = diversifyKeccakKey(divInput, CONTEXT_COOKIE, BITLEN, COST + addedCost);

    const ck = req.cookies[cookieName];
    if (ck === undefined || ck == '' || typeof(key) == "number") {
        return { success: false, plaintext: undefined };
    }

    const [aad, iv, tag, ciphertext] = ck.split('.');

    return tryGcmDecipher(ciphertext, hexStringToBuf(tag), aad, typeof(key) == "string" ? hexStringToBuf(key) : key, hexStringToBuf(iv));
}

export const gcmEncipher = (plaintext, aad, key, iv) => {
    const engine = createCipheriv(ALGO, key, iv).setAAD(aad, typeof(aad == 'string') ? { encoding: 'utf-8' } : {});
    
    const ciphertext = engine.update(plaintext, typeof(plaintext) == "string" ? "utf-8" : undefined);
    engine.final();
    const tag = engine.getAuthTag();

    return { ciphertext: ciphertext, tag: tag };
}

export const tryGcmDecipher = (ciphertext, tag, aad, key, iv) => {
    const engine = createDecipheriv(ALGO, key, iv).setAAD(aad, typeof(aad == 'string') ? { encoding: 'utf-8' } : {}).setAuthTag(tag);

    const plaintext = engine.update(ciphertext, typeof(ciphertext) == "string" ? "hex" : undefined);

    try {
        engine.final();

        return { success: true, plaintext: plaintext };
    } catch (err) {
        return { success: false, plaintext: undefined };
    }
}