import express from 'express';
import { handleCommand } from './handleCommand';

(async () => {
    const app = express();
    const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
    app.get('/', (req, res) => {
        res.send('Welcome to Validator!');
    });
    app.post('/command', express.json(), (req, res) => {
        (async () => {
            try {
                let body = req.body as { clientSecret: string, serverPublic: string, endpoint: string, command: string };
                let response = await handleCommand({
                    clientSecret: Buffer.from(body.clientSecret, 'base64'),
                    serverPublic: Buffer.from(body.serverPublic, 'base64'),
                    endpoint: body.endpoint,
                    command: body.command
                });
                res.status(200).send({
                    ok: true,
                    response
                });
            } catch (e) {
                console.warn(e);
                res.status(500).send({ ok: false });
            }
        })()
    });
    await new Promise<void>((resolve) => app.listen(port, () => resolve()));
    console.log('🚀 Server started at http://localhost:' + port + '/');
})();