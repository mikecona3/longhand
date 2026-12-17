// Stamp the program's own icon and name into the Windows executable (pure JavaScript, so it also works when building on Linux or a Mac).
const fs = require('node:fs'); const path = require('node:path');
exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const ResEdit = await import('resedit');
  const exePath = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + '.exe');
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'build/icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  for (const g of groups) ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, ico.icons.map(i => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  const v = ctx.packager.appInfo.version.split('.').map(Number);
  for (const lang of vi.getAllLanguagesForStringValues()) vi.setStringValues(lang, { ProductName: 'Longhand', FileDescription: 'Longhand', CompanyName: 'Michael Conaway', LegalCopyright: '', OriginalFilename: 'Longhand.exe', InternalName: 'Longhand' });
  vi.setFileVersion(v[0] || 1, v[1] || 0, v[2] || 0, 0); vi.setProductVersion(v[0] || 1, v[1] || 0, v[2] || 0, 0);
  vi.outputToResourceEntries(res.entries); res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log('  • stamped icon and version into', path.basename(exePath));
};
