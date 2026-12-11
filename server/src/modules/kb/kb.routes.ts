import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { requireMember } from '../../middleware/org.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { AppError } from '../../utils/errors.js';
import {
  handleCreateKb,
  handleDeleteKb,
  handleListKb,
  handleReindexKb,
  handleUpdateKb,
} from './kb.controller.js';
import { createKbSchema, kbIdParamSchema, updateKbSchema } from './kb.schema.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /\.(md|txt|pdf)$/i.test(file.originalname);
    if (!ok) {
      cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only .md, .txt, and .pdf files are supported'));
      return;
    }
    cb(null, true);
  },
});

function conditionalBodyValidation(req: Request, res: Response, next: NextFunction): void {
  if (req.file) {
    next();
    return;
  }
  validateRequest({ body: createKbSchema })(req, res, next);
}

export const kbAdminRouter = Router({ mergeParams: true });

kbAdminRouter.use(requireAuth, requireMember('owner', 'admin'));

kbAdminRouter.get('/', handleListKb);
kbAdminRouter.post('/', upload.single('file'), conditionalBodyValidation, handleCreateKb);
kbAdminRouter.post('/reindex', handleReindexKb);
kbAdminRouter.put(
  '/:id',
  validateRequest({ params: kbIdParamSchema, body: updateKbSchema }),
  handleUpdateKb,
);
kbAdminRouter.delete('/:id', validateRequest({ params: kbIdParamSchema }), handleDeleteKb);
