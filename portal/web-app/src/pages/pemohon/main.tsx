import { mount } from '@/components/shell/mount';
import { auth } from './session';
import { PemohonPage } from './PemohonPage';

// A visit without a pemohon session goes to the login page and shows nothing, as the old page did.
if (!auth.signedIn()) location.replace('/login.html');
else mount(<PemohonPage />);
