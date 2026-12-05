import fs from 'fs';
import path from 'path';

const dir = 'server/src/controllers';
const files = fs.readdirSync(dir);

files.forEach(f => {
  const p = path.join(dir, f);
  if (f.endsWith('.js')) {
    let content = fs.readFileSync(p, 'utf8');
    if (content.includes('import { AppError } from "../middlewares/error.js";')) {
      content = content.replace(
        'import { AppError } from "../middlewares/error.js";',
        'import { ApiError as AppError } from "../utils/ApiError.js";'
      );
      fs.writeFileSync(p, content);
      console.log('Fixed', f);
    }
  }
});

// Also fix upload.js
const uploadPath = 'server/src/middlewares/upload.js';
if (fs.existsSync(uploadPath)) {
  let uploadContent = fs.readFileSync(uploadPath, 'utf8');
  if (uploadContent.includes('import { AppError } from "./error.js";')) {
    uploadContent = uploadContent.replace(
      'import { AppError } from "./error.js";',
      'import { ApiError as AppError } from "../utils/ApiError.js";'
    );
    fs.writeFileSync(uploadPath, uploadContent);
    console.log('Fixed upload.js');
  }
}
