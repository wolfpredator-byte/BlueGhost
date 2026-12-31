// Il confronto tra il set di una build e le armature di oggi prova fino a due milioni di combinazioni: qui non blocca la pagina.
import { betterWith } from './armor-optimizer.js';

onmessage = ({ data: { id, armor, opts, current, fresh } }) => {
  let r = null;
  try { r = betterWith(armor, opts, current, fresh); } catch { /* un confronto non riuscito non è un avviso */ }
  postMessage({ id, r });
};
