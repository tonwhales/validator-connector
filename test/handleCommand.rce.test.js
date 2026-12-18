'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const { handleCommand } = require('../dist/handleCommand');

test('endpoint and command with shell metacharacters are argv-only (no RCE)', async () => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'validator-rce-'));
    const pwnedMarker = path.join(workDir, 'pwned');
    const argvLog = path.join(workDir, 'argv.log');
    const stubConsole = path.join(workDir, 'validator-engine-console-stub.sh');

    fs.writeFileSync(
        stubConsole,
        `#!/bin/sh
printf '%s\\0' "$@" > '${argvLog.replace(/'/g, `'\\''`)}'
printf 'connecting\\nconn ready\\nok\\n'
`,
        { mode: 0o755 },
    );

    const maliciousEndpoint = `127.0.0.1:1; touch '${pwnedMarker}'`;
    const maliciousCommand = `"; touch '${pwnedMarker}'; echo "`;

    const previousConsole = process.env.VALIDATOR_CONSOLE;
    process.env.VALIDATOR_CONSOLE = stubConsole;
    try {
        const result = await handleCommand({
            clientSecret: Buffer.from('test-secret'),
            serverPublic: Buffer.from('test-public'),
            endpoint: maliciousEndpoint,
            command: maliciousCommand,
        });
        assert.equal(result.stdout.trim(), 'ok');
    } finally {
        if (previousConsole === undefined) {
            delete process.env.VALIDATOR_CONSOLE;
        } else {
            process.env.VALIDATOR_CONSOLE = previousConsole;
        }
    }

    assert.equal(
        fs.existsSync(pwnedMarker),
        false,
        'shell injection must not create the marker file',
    );

    const argv = fs.readFileSync(argvLog).toString('utf8').split('\0').filter(Boolean);
    const endpointFlag = argv.indexOf('-a');
    assert.notEqual(endpointFlag, -1);
    assert.equal(argv[endpointFlag + 1], maliciousEndpoint);

    const cmdFlag = argv.lastIndexOf('--cmd');
    assert.notEqual(cmdFlag, -1);
    assert.equal(argv[cmdFlag + 1], maliciousCommand);
});