import { useState } from 'react';
import { Stethoscope } from 'lucide-react';

interface DoctorAvatarProps {
  name: string;
  imageUrl: string;
  sizeClass?: string;
}

export function DoctorAvatar({
  name,
  imageUrl,
  sizeClass = 'w-14 h-14',
}: DoctorAvatarProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !imageUrl) {
    return (
      <div
        className={`${sizeClass} rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-teal-700 shrink-0`}
        aria-label={name}
      >
        <Stethoscope className="w-6 h-6" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0`}
    />
  );
}
