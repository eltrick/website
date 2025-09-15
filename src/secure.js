const { kmac256 } = require('js-sha3');

const hexRequirement = /^[0-9a-f]+$/i;

const KMAC_KEY = Buffer.from(process.env.KMAC_KEY, 'hex');
const KMAC_IDX = parseInt(process.env.KMAC_IDX, 'hex');

const validateInput = (divInput) => {
    return divInput.match(hexRequirement) && divInput.length % 2 === 0;
};

const pad = (num, size) => {
    return num.toString(16).padStart(size, '0');
};

const diversifyKeccakKey = (divInput, context, bitlen, cost) => {
    if (divInput.length > 234 || !validateInput(divInput)) {
        return -1;
    }

    let preinput = divInput;
    let cmacInput = Buffer.from(pad(KMAC_IDX + context + 1) + "006B656363616B4B4446", "hex");

    const iter = Math.pow(2, cost);
    for (let _ = 0; _ < iter; _++) {
        preinput = kmac256(KMAC_KEY, preinput, bitlen, cmacInput);
    }

    return preinput;
};

module.exports = {
    diversifyKeccakKey
};
