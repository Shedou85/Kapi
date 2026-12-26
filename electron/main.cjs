const { app, BrowserWindow, Menu, Tray, nativeImage, session, shell } = require('electron');
const path = require('node:path');

let window;
let tray;
let quitting = false;

app.setAppUserModelId('lt.kapi.agronome');

function show() {
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function start() {
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
  session.defaultSession.setPermissionRequestHandler((_, permission, done) => done(permission === 'notifications'));

  window = new BrowserWindow({
    width: 1100, height: 700, minWidth: 380, minHeight: 560, backgroundColor: '#14291A',
    icon: path.join(__dirname, 'icon.png'),
    // Be šito paslėptame lange sulėtėtų jutiklių stebėjimas.
    webPreferences: { backgroundThrottling: false },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.loadFile(path.join(__dirname, '../dist/index.html'));

  // Uždarius langą Kapi lieka prie laikrodžio, kad galėtų įspėti.
  window.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    window.hide();
  });
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 18, height: 18 }));
  tray.setToolTip('Kapi prižiūri augalus');
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Atidaryti Kapi', click: show }, { label: 'Išjungti', click: () => app.quit() }]));
  tray.on('click', show);
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', show);
  app.on('activate', show);
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(start);
} else {
  app.quit();
}
