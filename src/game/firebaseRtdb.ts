import { getApps, initializeApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';
import { GAME_CONFIG } from './config';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(GAME_CONFIG.firebase);

export const rtdb = getDatabase(app, GAME_CONFIG.firebase.databaseURL);
