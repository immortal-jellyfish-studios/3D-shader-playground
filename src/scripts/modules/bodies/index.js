import solid from './solid.js';
import blob from './blob.js';
import skin from './skin.js';
import jitterballs from './jitterballs.js';

/* The body shelf: what the model is made of, and how it answers the cursor. Works with every shader. */
export const BODY_GROUPS = [{ id: 'bodies', label: 'Bodies', items: [solid, blob, skin, jitterballs] }];
