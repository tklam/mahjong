// Loads the browser scripts into Node.
const path = require('path');
for (const f of ['rules', 'game', 'style', 'ai']) require(path.join(__dirname, '../web/js', f + '.js'));
module.exports = { Rules: globalThis.Rules, Game: globalThis.Game, AI: globalThis.AI, Style: globalThis.Style };
