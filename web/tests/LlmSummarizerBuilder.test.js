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
