const { MongoClient } = require("mongodb");
const bcrypt = require("bcryptjs");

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

    let result = await bcrypt.compare(password, account.hash)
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

    let rHash = await bcrypt.hash(password, saltRounds);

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

module.exports = (app) => {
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
            console.log(exception);
            res.status(500).send(JSON.stringify({
                value: false,
                message: "Something has gone terribly wrong."
            }));
        }
    });

    app.get("/login", (req, res) => {
        let html = `
                <html>
                    <head>
                        <link rel="icon" type="image/x-icon" href="public/img/favicon.ico">
                        <meta charset="utf-8">
                        <title>Login</title>
                        <link rel="stylesheet" type="text/css" href="public/css/home.css">
                    </head>
                    <body>
                        <h1>Login / Sign up</h1>
                        <div id="login_div">
                            <form method="POST" action="/auth" accept-charset="utf-8" style="text-align:center; margin:32px">
                                <input type="text" name="username" placeholder="Username" style="margin-bottom:4px" size="50" /><br>
                                <input type="password" name="password" placeholder="Password" style="margin-bottom:8px" size="50" /><br>
                                <input type="submit" name="action" value="Login" />
                                <input type="submit" name="action" value="Sign up" />
                            </form>
                        </div>
                        <p>Username/Password requirements:</p>
                        <ul>
                            <li>Username must be at least 3 characters long</li>
                            <li>Username must only contain alphanumeric characters and underscores</li>
                            <li>Password must be between 8 and 32 characters long, inclusive</li>
                            <li>Please pick a good password</li>
                        </ul>
                    </body>
                </html>`
        res.set("Content-Type", "text/html");
        res.status(200).send(html);
    });


}
