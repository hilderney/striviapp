'use strict';

const { showInitialAdminPassword } = require('../desktop/initialAdminDialog');

describe('initialAdminDialog', () => {
  it('mostra usuário e senha e só copia depois que a pessoa responde', async () => {
    const events = [];
    const dialog = {
      showMessageBox: async (options) => {
        events.push({ dialog: options });
        return { response: 0 };
      },
    };
    const clipboard = { writeText: (text) => events.push({ copied: text }) };

    await showInitialAdminPassword({
      dialog,
      clipboard,
      username: 'admin',
      password: 'senha-gerada',
    });

    expect(events).toHaveLength(2);
    expect(events[0].dialog.detail).toContain('Usuário: admin');
    expect(events[0].dialog.detail).toContain('Senha: senha-gerada');
    expect(events[0].dialog.buttons).toEqual(['Copiar senha e continuar']);
    expect(events[1]).toEqual({ copied: 'senha-gerada' });
  });
});
