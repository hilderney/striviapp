'use strict';

/**
 * Mostra a senha gerada para o ADM inicial. O app empacotado não tem console,
 * então esta janela é a única chance de a pessoa ver a senha.
 */
async function showInitialAdminPassword({ dialog, clipboard, username, password }) {
  await dialog.showMessageBox({
    type: 'info',
    title: 'Striviapp',
    message: 'Guarde a senha do primeiro acesso',
    detail:
      `Usuário: ${username}\nSenha: ${password}\n\n` +
      'Ela não será mostrada de novo. Ao fechar esta janela, a senha é copiada para a ' +
      'área de transferência. Depois de entrar, use "Trocar senha" para definir a sua.',
    buttons: ['Copiar senha e continuar'],
    noLink: true,
  });
  clipboard.writeText(password);
}

module.exports = {
  showInitialAdminPassword,
};
