import { generateSyntheticPdfs } from './generateSyntheticPdfs.js';
import path from 'path';

const outDir = path.resolve(process.cwd(), 'server/fixtures');
generateSyntheticPdfs(outDir)
  .then(() => console.log('Done generating synthetic PDFs.'))
  .catch((err) => {
    console.error('Error generating PDFs:', err);
    process.exit(1);
  });
