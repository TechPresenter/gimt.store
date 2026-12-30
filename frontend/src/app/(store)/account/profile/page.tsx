import { ProfileView } from '@/components/account/profile-view';
import { buildMetadata } from '@/lib/seo';
import { getSite } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () => buildMetadata({ title: 'Profile and password', path: routes.profile, noindex: true });

export default async function ProfilePage() {
  const { settings } = await getSite();
  return <ProfileView offersWhatsApp={settings.whatsapp_updates} />;
}
