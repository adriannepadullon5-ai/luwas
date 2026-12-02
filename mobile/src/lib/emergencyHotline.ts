/** Campus hotline shown on the emergency overlay. Kept in one place so the spoken label,
 * visible number, and dial URL can never drift apart. */
export const CAMPUS_HOTLINE_DISPLAY = '0917 100 0000';
export const CAMPUS_HOTLINE_TEL = 'tel:09171000000';

export function hotlineAccessibilityLabel(): string {
  return `Call campus emergency hotline at ${CAMPUS_HOTLINE_DISPLAY}`;
}
