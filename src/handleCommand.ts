import util from 'util';
import childProcess from 'child_process';
import fs from 'fs';
import tmp from 'tmp';

const execFile = util.promisify(childProcess.execFile);

const DEFAULT_VALIDATOR_CONSOLE =
    '/usr/src/validator-engine-console/validator-engine-console';

function validatorConsolePath(): string {
    return process.env.VALIDATOR_CONSOLE ?? DEFAULT_VALIDATOR_CONSOLE;
}

export async function handleCommand(args: {
    clientSecret: Buffer;
    serverPublic: Buffer;
    endpoint: string;
    command: string;
}) {
    const secretFile = tmp.fileSync();
    const publicFile = tmp.fileSync();
    try {
        fs.writeFileSync(secretFile.fd, args.clientSecret);
        fs.writeFileSync(publicFile.fd, args.serverPublic);
        const res = await execFile(validatorConsolePath(), [
            '-k', secretFile.name,
            '-p', publicFile.name,
            '-a', args.endpoint,
            '-v', '0',
            '--cmd', args.command,
        ], {
            timeout: 15000,
            env: {
                ...process.env,
                LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH ?? '/usr/lib/x86_64-linux-gnu',
            },
        });

        let stdout = res.stdout.split('\n');
        if (stdout[0].startsWith('connecting')) {
            stdout = stdout.slice(1);
        }
        if (stdout[0].startsWith('local key: ')) {
            stdout = stdout.slice(1);
        }
        if (stdout[0].startsWith('remote key: ')) {
            stdout = stdout.slice(1);
        }
        if (stdout[0].startsWith('conn ready')) {
            stdout = stdout.slice(1);
        }
        return {
            stderr: res.stderr,
            stdout: stdout.join('\n'),
        };
    } finally {
        secretFile.removeCallback();
        publicFile.removeCallback();
    }
}