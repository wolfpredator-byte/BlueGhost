// Il confronto tra il set di una build e le armature di oggi prova fino a due milioni di combinazioni: qui non blocca la pagina.
import { betterSet } from './armor-optimizer.js';

onmessage = ({ data: { id, armor, opts, current } }) => {
  let r = null;
  try { r = betterSet(armor, opts, current); } catch { /* un confronto non riuscito non è un avviso */ }
  postMessage({ id, r });
};
