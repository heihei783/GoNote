import { STORAGE_MODE } from '../data/config';
import { folderService as localFolderService } from './local/folderService';
import { folderService as remoteFolderService } from './remote/folderService';

export const folderService = STORAGE_MODE === 'remote' ? remoteFolderService : localFolderService;
