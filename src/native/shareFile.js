// Hands a file to the iPhone share sheet (save to Files, send, post). The web view can't download.
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

async function share(filename) {
  const { uri } = await Filesystem.getUri({ path: filename, directory: Directory.Cache });
  try {
    await Share.share({ files: [uri] });
    return 'shared';
  } catch (e) {
    if (/cancel/i.test(e?.message || '')) return 'cancelled';
    throw e;
  } finally {
    Filesystem.deleteFile({ path: filename, directory: Directory.Cache }).catch(() => {});
  }
}

export async function shareText(text, filename) {
  await Filesystem.writeFile({ path: filename, directory: Directory.Cache, data: text, encoding: Encoding.UTF8 });
  return share(filename);
}

export async function shareCanvas(canvas, filename) {
  await Filesystem.writeFile({ path: filename, directory: Directory.Cache, data: canvas.toDataURL('image/png').split(',')[1] });
  return share(filename);
}
