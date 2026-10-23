import React from 'react';
import { 
  Upload, 
  FileSearch, 
  GitCompare, 
  AlertTriangle, 
  CheckCircle2, 
  ShieldCheck,
  Check 
} from 'lucide-react';
import { GateNumber, VerificationStatus } from '@soichi/shared';
import { useLang } from '../../contexts/LanguageContext';

interface StepperProps {
  currentGate: GateNumber | 5; // 5 represents Complete/Final stage
  gateStatuses: Record<GateNumber, VerificationStatus>;
  onSelectGate?: (gate: GateNumber | 5) => void;
}

export const Stepper: React.FC<StepperProps> = ({ currentGate, gateStatuses, onSelectGate }) => {
  const { t } = useLang();

  const steps = [
    { num: 1, label: t.workflow.stepper.gate1, icon: FileSearch, status: gateStatuses[1] },
    { num: 2, label: t.workflow.stepper.gate2, icon: GitCompare, status: gateStatuses[2] },
    { num: 3, label: t.workflow.stepper.gate3, icon: AlertTriangle, status: gateStatuses[3] },
    { num: 4, label: t.workflow.stepper.gate4, icon: ShieldCheck, status: gateStatuses[4] },
    { 
      num: 5, 
      label: t.workflow.stepper.complete, 
      icon: CheckCircle2, 
      status: gateStatuses[4] === 'VERIFIED' ? 'COMPLETED' : 'NOT_STARTED' 
    },
  ];

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="flex items-center justify-between relative">
        {/* Background connecting bar */}
        <div className="absolute top-5 left-8 right-8 h-0.5 bg-slate-200 -z-0" />

        {steps.map((step) => {
          const isCurrent = currentGate === step.num;
          const isVerified = step.status === 'VERIFIED' || step.status === 'COMPLETED';
          const isAwaiting = step.status === 'AWAITING_HUMAN';

          return (
            <div
              key={step.num}
              onClick={() => onSelectGate && isVerified && onSelectGate(step.num as any)}
              className={`flex flex-col items-center relative z-10 cursor-default ${
                isVerified && onSelectGate ? 'cursor-pointer hover:opacity-90' : ''
              }`}
            >
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs transition-all shadow-sm ${
                  isVerified
                    ? 'bg-emerald-600 text-white ring-4 ring-emerald-100'
                    : isAwaiting || isCurrent
                    ? 'bg-teal-600 text-white ring-4 ring-teal-100 animate-pulse'
                    : 'bg-slate-100 text-slate-400 border border-slate-200'
                }`}
              >
                {isVerified ? (
                  <Check className="w-5 h-5 stroke-[3]" />
                ) : (
                  <step.icon className="w-5 h-5" />
                )}
              </div>

              <div className="mt-2 text-center">
                <span
                  className={`text-xs font-bold block ${
                    isCurrent || isAwaiting
                      ? 'text-teal-900'
                      : isVerified
                      ? 'text-emerald-700'
                      : 'text-slate-400'
                  }`}
                >
                  {step.label}
                </span>
                <span className="text-[10px] text-slate-500 font-medium block">
                  {step.status === 'VERIFIED'
                    ? 'Đã xác thực'
                    : step.status === 'AWAITING_HUMAN'
                    ? 'Chờ người duyệt'
                    : step.status === 'PROCESSING'
                    ? 'Đang xử lý...'
                    : step.status === 'COMPLETED'
                    ? 'Đã lưu trữ'
                    : 'Chưa bắt đầu'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
