/** Six digits, each as likely as the others. */
export function randomPin(): string {
  let pin = "";
  while (pin.length < 6) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    // With 250 to 255 the digits from 0 to 5 would come more often.
    if (byte < 250) pin += String(byte % 10);
  }
  return pin;
}
