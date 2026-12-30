import { readStored } from '../storage';
import { isStaff } from './staff';

/** In the address or in localStorage: counts a browser that is driven by a program, for the tests of the project. */
const TEST_KEY = 'gimt_count_test';

export const isRobot = () => navigator.webdriver && !new URLSearchParams(location.search).has(TEST_KEY) && !readStored(TEST_KEY, false);

export const isSkipped = (skipsStaff: boolean) => /^\/(admin|studio-preview)(\/|$)/.test(location.pathname) || (skipsStaff && isStaff());

/** Do Not Track or Global Privacy Control: such a visitor is never recognised, whatever was agreed to. */
export const refusesTracking = () => navigator.doNotTrack === '1' || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
