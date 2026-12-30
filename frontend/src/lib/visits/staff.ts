import { readStored, writeStored } from '../storage';

const KEY = 'gimt_staff';

/** The panel notes in the browser that somebody of the team works here, so that the shop leaves out their visits. */
export const rememberStaff = () => writeStored(KEY, true);
export const forgetStaff = () => writeStored(KEY, null);
export const isStaff = () => readStored<unknown>(KEY, false) === true;
