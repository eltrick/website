import { compare, hash as _hash } from "bcryptjs";
import { MongoClient } from "mongodb";
import { join } from 'path';
import { __dirname, tryReadAndServeFile } from './index.js';
import { customLog } from './custom.js';

const saltRounds = 10;

const DB_URI = process.env.DB_URI;
const client = new MongoClient(DB_URI);

const usernameRegex = /[A-Za-z0-9_]+/g;

async function findUser(username, password, res) {
    const hashes = await client.db("accounts").collection("hashes");

    const account = await hashes.findOne({ username: username });
    if (account == null) {
        return res.status(400).send(JSON.stringify({
            value: false,
            message: "Account not found"
        }));
    }
    if (account.username != username) {
        return res.status(400).send(JSON.stringify({
            value: false,
            message: "Account not found"
        }));
    }

    let result = await compare(password, account.hash)
    if (result) {
        // TODO: send cookie of some kind
        res.status(200).send(JSON.stringify({
            value: true,
            message: "Account found",
        }));
    } else {
        // TODO: Handle invalid login
        res.status(401).send(JSON.stringify({
            value: false,
            message: "Invalid password"
        }));
    }
}

async function createAccount(username, password, res) {
    if (username.length < 3) {
        res.status(400).send(JSON.stringify({
            value: false,
            message: "Username must be at least 3 characters long"
        }));
        return;
    }

    if (username.replaceAll(usernameRegex, "").length > 0) {
        res.status(400).send(JSON.stringify({
            value: false,
            message: "Username must only contain alphanumeric characters and underscores"
        }));
        return;
    }

    if (password.length < 8) {
        res.status(400).send(JSON.stringify({
            value: false,
            message: "Password must be at least 8 characters long."
        }));
        return;
    }

    if (password.length > 32) {
        res.status(400).send(JSON.stringify({
            value: false,
            message: "Password must be at most 32 characters long."
        }));
        return;
    }

    const hashes = await client.db("accounts").collection("hashes");

    let usernameCheck = await hashes.findOne({ username: username });
    if (usernameCheck != null) {
        res.status(409).send(JSON.stringify({
            value: false,
            message: "Username already exists"
        }));
        return;
    }

    let rHash = await _hash(password, saltRounds);

    try {
        await hashes.insertOne({username: username, hash: rHash});
        res.status(201).send(JSON.stringify({
            value: true,
            message: "Account creation successful"
        }));
    } catch (exception) {
        res.status(500).send(JSON.stringify({
            value: false,
            message: "Account creation unsuccessful"
        }));
    }
}

export default (app) => {
    app.post("/auth", async (req, res) => {
        res.set("Content-Type", "application/json");
        try {
            await client.connect();
            const { username, password, action } = req.body;

            if (action == "Login") {
                await findUser(username, password, res);
            } else if (action == "Sign up") {
                await createAccount(username, password, res);
            }
        } catch (exception) {
            customLog(exception);
            res.status(500).send(JSON.stringify({
                value: false,
                message: "Something has gone terribly wrong."
            }));
        }
    });

    app.get("/login", (req, res) => {
        tryReadAndServeFile(join("interpages", "login.html"), res);
    });
}
