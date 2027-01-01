import { storage } from "void/storage";

/** The keys of everything in the test's file storage. */
export async function storedKeys(): Promise<string[]> {
  const { objects } = await storage.list();
  return objects.map(({ key }) => key);
}

/** The text of one stored file, or null when there is none. */
export async function storedText(key: string): Promise<string | null> {
  const file = await storage.get(key);
  return file ? new TextDecoder().decode(await file.arrayBuffer()) : null;
}
