const fs = require('fs/promises');
const { LlmSummarizerBuilder } = require('../src/pipeline/LlmSummarizerBuilder');
const { verifyPassword } = require('../src/modules/authService');
const phase1Api = require('../src/api');
const { createTempDir } = require('./helpers/fixtures');

describe('LlmSummarizerBuilder', () => {
  let outputDir;
  let logsDir;
  let dbPath;
  let staticDir;

  beforeEach(async () => {
    outputDir = await createTempDir('llm-builder-output-');
    logsDir = await createTempDir('llm-builder-logs-');
    dbPath = `${await createTempDir('llm-builder-data-')}/app.db`;
    staticDir = await createTempDir('llm-builder-static-');
    await fs.writeFile(`${staticDir}/index.html`, '<html></html>');
  });

  afterEach(async () => {
    await fs.rm(outputDir, { recursive: true, force: true });
    await fs.rm(logsDir, { recursive: true, force: true });
    await fs.rm(staticDir, { recursive: true, force: true });
  });

  test('[F2-51] build() sem serve() deve criar app headless', async () => {
    const app = LlmSummarizerBuilder.create()
      .fromPhase1Api(phase1Api)
      .withPersistence('memory')
      .withoutServer()
      .build();

    await app.start();
    expect(app.url).toBeNull();
    expect(app.llmModelService).toBeTruthy();
    await app.close();
  });

  test('[F2-52] withPersistence("memory") deve injetar adapter nos services', async () => {
    const app = LlmSummarizerBuilder.create()
      .fromPhase1Api(phase1Api)
      .withPersistence('memory')
      .withoutServer()
      .build();

    await app.start();
    const model = await app.llmModelService.create({
      name: 'Test',
      provider: 'ollama',
      modelId: 'llama3',
    }, 'test-user-1');
    expect(model.id).toBeTruthy();
    await app.close();
  });

  test('[F2-53] registerLlmProviders deve registrar apenas tipos conhecidos', () => {
    expect(() =>
      LlmSummarizerBuilder.create().registerLlmProviders(['ollama', 'unknown']),
    ).toThrow('Unknown LLM provider');
  });

  test('[F2-54] start()/close() ciclo completo sem leak de handles', async () => {
    const app = LlmSummarizerBuilder.create()
      .fromPhase1Api(phase1Api)
      .outputTo(outputDir)
      .withLogs(logsDir)
      .withPersistence('memory')
      .serve({ port: 0, host: '127.0.0.1', staticDir })
      .build();

    await app.start();
    expect(app.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    await app.close();
    await app.close();
  });

  test('links de jobs usam a porta real quando serve({ port: 0 })', async () => {
    const app = LlmSummarizerBuilder.create()
      .fromPhase1Api(phase1Api)
      .outputTo(outputDir)
      .withLogs(logsDir)
      .withPersistence('memory')
      .serve({ port: 0, host: '127.0.0.1', staticDir })
      .build();

    await app.start();

    await app.persistence.createLlmJob({
      userId: 'test-user-1',
      llmModelId: 'model-1',
      sourceFile: 'relatorio.csv',
      sourceType: 'csv',
      status: 'completed',
      responseFile: 'llm_response_1.json',
    });

    const [job] = await app.llmProcessService.listJobs({}, 'test-user-1');
    expect(job.responseUrl).toBe(`${app.url}/open/llm_response_1.json`);
    expect(job.responseUrl).not.toContain(':0/');

    await app.close();
  });
});

describe('LlmSummarizerBuilder — senha do ADM inicial', () => {
  let logsDir;
  let dataDir;
  let previousPassword;

  beforeEach(async () => {
    previousPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
    logsDir = await createTempDir('llm-builder-seed-logs-');
    dataDir = await createTempDir('llm-builder-seed-data-');
  });

  afterEach(async () => {
    if (previousPassword === undefined) {
      delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
    } else {
      process.env.BOOTSTRAP_ADMIN_PASSWORD = previousPassword;
    }
    await fs.rm(logsDir, { recursive: true, force: true });
    await fs.rm(dataDir, { recursive: true, force: true });
  });

  // Sobe e fecha o app; devolve o que foi mostrado e o hash gravado para o ADM.
  async function boot(dbName, auth) {
    const shown = [];
    const app = LlmSummarizerBuilder.create()
      .fromPhase1Api(phase1Api)
      .withLogs(logsDir)
      .withPersistence('sqlite', { dbPath: `${dataDir}/${dbName}` })
      .withAuth(auth ?? { onInitialAdminPassword: async (admin) => shown.push(admin) })
      .withoutServer()
      .build();

    await app.start();
    const { password_hash: passwordHash } = await app.persistence.getUserByUsername('admin');
    await app.close();
    return { shown, passwordHash };
  }

  test('[F8-137] sem BOOTSTRAP_ADMIN_PASSWORD gera senha aleatória por instalação', async () => {
    const first = await boot('a.db');
    const second = await boot('b.db');

    expect(first.shown).toEqual([{ username: 'admin', password: expect.any(String) }]);
    expect(first.shown[0].password.length).toBeGreaterThanOrEqual(24);
    expect(verifyPassword(first.shown[0].password, first.passwordHash)).toBe(true);
    expect(second.shown[0].password).not.toBe(first.shown[0].password);
  });

  test('[F8-138] com BOOTSTRAP_ADMIN_PASSWORD usa o valor e não mostra senha', async () => {
    process.env.BOOTSTRAP_ADMIN_PASSWORD = 'senha-definida-no-env';

    const { shown, passwordHash } = await boot('a.db');

    expect(verifyPassword('senha-definida-no-env', passwordHash)).toBe(true);
    expect(shown).toEqual([]);
  });

  test('[F8-139] segundo boot no mesmo banco não mostra nem troca a senha', async () => {
    const first = await boot('a.db');
    const second = await boot('a.db');

    expect(first.shown).toHaveLength(1);
    expect(second.shown).toEqual([]);
    expect(second.passwordHash).toBe(first.passwordHash);
  });

  test('[F8-140] a senha gerada sai no console e nunca nos arquivos de log', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    let output;
    let passwordHash;
    try {
      ({ passwordHash } = await boot('a.db', {}));
      output = warn.mock.calls.flat().join('\n');
    } finally {
      warn.mockRestore();
    }

    const password = output.match(/Senha: (\S+)/)?.[1];
    expect(password).toBeTruthy();
    expect(verifyPassword(password, passwordHash)).toBe(true);

    const logFiles = await fs.readdir(logsDir);
    expect(logFiles.length).toBeGreaterThan(0);
    for (const name of logFiles) {
      const content = await fs.readFile(`${logsDir}/${name}`, 'utf8');
      expect(content).toContain('ADM inicial');
      expect(content).not.toContain(password);
    }
  });
});

describe('LlmSummarizerBuilder — credenciais aposentadas', () => {
  const { hashPassword } = require('../src/modules/authService');
  const {
    RETIRED_BOOTSTRAP_PASSWORD,
    RETIRED_QA_PASSWORDS,
  } = require('../src/modules/retiredCredentials');
  let logsDir;
  let dataDir;
  let previousPassword;
  let previousUser;

  beforeEach(async () => {
    previousPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    previousUser = process.env.BOOTSTRAP_ADMIN_USER;
    delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
    delete process.env.BOOTSTRAP_ADMIN_USER;
    logsDir = await createTempDir('llm-builder-retired-logs-');
    dataDir = await createTempDir('llm-builder-retired-data-');
  });

  afterEach(async () => {
    if (previousPassword === undefined) {
      delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
    } else {
      process.env.BOOTSTRAP_ADMIN_PASSWORD = previousPassword;
    }
    if (previousUser === undefined) {
      delete process.env.BOOTSTRAP_ADMIN_USER;
    } else {
      process.env.BOOTSTRAP_ADMIN_USER = previousUser;
    }
    await fs.rm(logsDir, { recursive: true, force: true });
    await fs.rm(dataDir, { recursive: true, force: true });
  });

  async function withSqlite(dbPath, fn) {
    const { createPersistenceAdapter } = require('../src/adapters/persistenceAdapter');
    const persistence = createPersistenceAdapter('sqlite', { dbPath });
    await persistence.init();
    try {
      return await fn(persistence);
    } finally {
      await persistence.close();
    }
  }

  async function boot(dbName, auth) {
    const shown = [];
    const dbPath = `${dataDir}/${dbName}`;
    const app = LlmSummarizerBuilder.create()
      .fromPhase1Api(phase1Api)
      .withLogs(logsDir)
      .withPersistence('sqlite', { dbPath })
      .withAuth(auth ?? { onInitialAdminPassword: async (admin) => shown.push(admin) })
      .withoutServer()
      .build();

    await app.start();
    const users = await app.persistence.listUsers();
    await app.close();
    return { shown, users, dbPath };
  }

  test('[F8-141] banco novo fica só com o ADM inicial', async () => {
    const { users } = await boot('fresh.db');
    expect(users.map((user) => user.username)).toEqual(['admin']);
  });

  test('[F8-142] conta QA com a senha antiga é desativada e as sessões são revogadas', async () => {
    const dbPath = `${dataDir}/qa.db`;
    const seeded = await withSqlite(dbPath, async (persistence) => {
      await persistence.createUser({
        username: 'admin',
        passwordHash: 'scrypt:local:admin',
        role: 'ADM',
      });
      const heron = await persistence.createUser({
        username: 'Heron',
        passwordHash: hashPassword(RETIRED_QA_PASSWORDS.Heron),
        role: 'ADM',
      });
      await persistence.insertRefreshToken({
        tokenHash: 'heron-session',
        userId: heron.id,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
      return heron;
    });

    await boot('qa.db');

    await withSqlite(dbPath, async (persistence) => {
      const heron = await persistence.getUserByUsername('Heron');
      const session = await persistence.getRefreshToken('heron-session');
      expect(heron).toBeTruthy();
      expect(heron.id).toBe(seeded.id);
      expect(verifyPassword(RETIRED_QA_PASSWORDS.Heron, heron.password_hash)).toBe(false);
      expect(verifyPassword('qualquer-senha', heron.password_hash)).toBe(false);
      expect(session.revoked_at).toBeTruthy();
    });
  });

  test('[F8-143] conta com o mesmo nome e outra senha permanece intacta', async () => {
    const dbPath = `${dataDir}/legit.db`;
    const originalHash = hashPassword('senha-legitima-heron');
    await withSqlite(dbPath, async (persistence) => {
      await persistence.createUser({
        username: 'admin',
        passwordHash: 'scrypt:local:admin',
        role: 'ADM',
      });
      await persistence.createUser({
        username: 'Heron',
        passwordHash: originalHash,
        role: 'ADM',
      });
    });

    await boot('legit.db');

    await withSqlite(dbPath, async (persistence) => {
      const heron = await persistence.getUserByUsername('Heron');
      expect(heron.password_hash).toBe(originalHash);
    });
  });

  test('[F8-144] ADM que ainda aceita a senha bootstrap antiga recebe senha nova uma vez', async () => {
    const dbPath = `${dataDir}/admin.db`;
    await withSqlite(dbPath, async (persistence) => {
      await persistence.createUser({
        username: 'admin',
        passwordHash: hashPassword(RETIRED_BOOTSTRAP_PASSWORD),
        role: 'ADM',
      });
    });

    const first = await boot('admin.db');
    expect(first.shown).toEqual([{ username: 'admin', password: expect.any(String) }]);
    expect(first.shown[0].password.length).toBeGreaterThanOrEqual(24);

    await withSqlite(dbPath, async (persistence) => {
      const admin = await persistence.getUserByUsername('admin');
      expect(verifyPassword(RETIRED_BOOTSTRAP_PASSWORD, admin.password_hash)).toBe(false);
      expect(verifyPassword(first.shown[0].password, admin.password_hash)).toBe(true);
    });
  });

  test('[F8-145] ADM com outra senha não é rotacionado', async () => {
    const dbPath = `${dataDir}/kept.db`;
    const originalHash = hashPassword('senha-atual-do-admin');
    await withSqlite(dbPath, async (persistence) => {
      await persistence.createUser({
        username: 'admin',
        passwordHash: originalHash,
        role: 'ADM',
      });
    });

    const { shown } = await boot('kept.db');
    expect(shown).toEqual([]);

    await withSqlite(dbPath, async (persistence) => {
      const admin = await persistence.getUserByUsername('admin');
      expect(admin.password_hash).toBe(originalHash);
    });
  });

  test('[F8-146] rotação usa BOOTSTRAP_ADMIN_PASSWORD quando definida', async () => {
    process.env.BOOTSTRAP_ADMIN_PASSWORD = 'senha-definida-no-env';
    const dbPath = `${dataDir}/env.db`;
    await withSqlite(dbPath, async (persistence) => {
      await persistence.createUser({
        username: 'admin',
        passwordHash: hashPassword(RETIRED_BOOTSTRAP_PASSWORD),
        role: 'ADM',
      });
    });

    const { shown } = await boot('env.db');
    expect(shown).toEqual([]);

    await withSqlite(dbPath, async (persistence) => {
      const admin = await persistence.getUserByUsername('admin');
      expect(verifyPassword('senha-definida-no-env', admin.password_hash)).toBe(true);
    });
  });

  test('[F8-147] segundo boot não troca de novo a senha rotacionada', async () => {
    const dbPath = `${dataDir}/once.db`;
    await withSqlite(dbPath, async (persistence) => {
      await persistence.createUser({
        username: 'admin',
        passwordHash: hashPassword(RETIRED_BOOTSTRAP_PASSWORD),
        role: 'ADM',
      });
    });

    const first = await boot('once.db');
    const second = await boot('once.db');
    expect(first.shown).toHaveLength(1);
    expect(second.shown).toEqual([]);

    await withSqlite(dbPath, async (persistence) => {
      const admin = await persistence.getUserByUsername('admin');
      expect(verifyPassword(first.shown[0].password, admin.password_hash)).toBe(true);
    });
  });

  test('[F8-148] a senha aposentada no .env é ignorada em banco novo e na rotação', async () => {
    process.env.BOOTSTRAP_ADMIN_PASSWORD = RETIRED_BOOTSTRAP_PASSWORD;
    await withSqlite(`${dataDir}/old-env.db`, (persistence) =>
      persistence.createUser({
        username: 'admin',
        passwordHash: hashPassword(RETIRED_BOOTSTRAP_PASSWORD),
        role: 'ADM',
      }),
    );

    for (const dbName of ['new-env.db', 'old-env.db']) {
      const { shown, users } = await boot(dbName);
      expect(shown).toHaveLength(1);
      expect(verifyPassword(shown[0].password, users[0].password_hash)).toBe(true);
      expect(verifyPassword(RETIRED_BOOTSTRAP_PASSWORD, users[0].password_hash)).toBe(false);
    }
  });
});
