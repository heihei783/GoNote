import { STORAGE_MODE } from '../data/config';
import { authService as localAuthService } from './local/authService';
import { authService as remoteAuthService } from './remote/authService';

export const authService = STORAGE_MODE === 'remote' ? remoteAuthService : localAuthService;
