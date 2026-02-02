import React from 'react';
import { Mic, Construction } from 'lucide-react';

const VoiceCommands = () => {
  return (
    <div className="w-full p-6">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-800 flex items-center justify-center">
          <Mic className="w-7 h-7 text-slate-300" />
        </div>
        <div className="mt-4 text-2xl font-bold text-white">Sesli Sohbet</div>
        <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-800 text-slate-300 text-sm">
          <Construction className="w-4 h-4" />
          Yakında Eklenecek
        </div>
        <div className="mt-4 text-slate-400">
          Bu özellik geçici olarak kapalıdır. Hazır olduğunda burada aktif edilecektir.
        </div>
      </div>
    </div>
  );
};

export default VoiceCommands;
