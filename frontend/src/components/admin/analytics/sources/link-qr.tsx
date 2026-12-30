import { Download } from 'lucide-react';
import { QrImage } from '@/components/admin/profile/qr-image';
import { Button } from '@/components/ui/button';
import { saveBlob } from '@/lib/admin/api';
import { qrCode } from '@/lib/qr';

const EDGE = 4;
const DOT = 16;

/** Sharp enough for a poster: every dot is 16 pixels wide. */
function savePicture(rows: boolean[][], filename: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = (rows.length + 2 * EDGE) * DOT;
  const pen = canvas.getContext('2d');
  if (!pen) return;
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = '#000';
  rows.forEach((row, y) => row.forEach((dark, x) => dark && pen.fillRect((x + EDGE) * DOT, (y + EDGE) * DOT, DOT, DOT)));
  canvas.toBlob((picture) => picture && saveBlob(picture, filename));
}

/** The link as a picture that a phone can read, for flyers and posters. */
export function LinkQr({ link, name }: { link: string; name: string }) {
  const rows = qrCode(link);
  if (!rows) return <p className="mt-4 text-[13px] text-ink-600">The link is too long for a QR code. Choose shorter names.</p>;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-4">
      <QrImage text={link} label="QR code of the link" />
      <div className="min-w-0 flex-1 basis-60">
        <p className="text-sm font-semibold text-ink-950">QR code for a flyer or poster</p>
        <p className="mt-1 mb-3 max-w-md text-[13px] text-ink-600">A phone camera opens the link from it. Print it at least 2 cm wide, leave the white edge around it, and try it with your phone first.</p>
        <Button size="sm" variant="outline" icon={<Download size={16} />} onClick={() => savePicture(rows, `qr-${name}.png`)}>
          Save as a picture
        </Button>
      </div>
    </div>
  );
}
