import { STORAGE_MODE } from '../data/config';
import { tagService as localTagService } from './local/tagService';
import { tagService as remoteTagService } from './remote/tagService';

export const tagService = STORAGE_MODE === 'remote' ? remoteTagService : localTagService;
