/** Copies a text; false if the browser refused or has no clipboard (only https and localhost have one). */
export async function copyText(text: string): Promise<boolean> {
  const clipboard = navigator.clipboard as Clipboard | undefined; // the DOM types leave out the missing case
  try {
    await clipboard?.writeText(text);
    return clipboard !== undefined;
  } catch {
    return false;
  }
}
