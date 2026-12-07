import { importFile, importFileStream } from './api/index.js';

export function pendingImport(file) {
  return { file, id: crypto.randomUUID(), done: false, error: '', reused: false };
}

function encodeFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('无法读取文件。'));
    reader.readAsDataURL(file);
  });
}

async function dimensions(file) {
  try {
    const bitmap = await createImageBitmap(file);
    try { return { width: bitmap.width, height: bitmap.height }; }
    finally { bitmap.close(); }
  } catch {
    return {};
  }
}

export async function importLocalFile(item, folderId, tags, onProgress) {
  const { file, id } = item;
  if (file.size > 2 * 1024 ** 3) throw new Error('超过 2 GB。');
  const suffix = file.name.match(/\.([^.]+)$/);
  const name = suffix ? file.name.slice(0, -suffix[0].length) : file.name;
  const metadata = { requestId: id, name, extension: suffix?.[1] || '', folderId, tags };
  if (file.size > 20 * 1024 ** 2) {
    onProgress(0);
    return importFileStream(file, metadata, onProgress);
  }
  return importFile({ ...metadata, image: await encodeFile(file), ...await dimensions(file) });
}
