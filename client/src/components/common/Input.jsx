import { forwardRef } from "react";
import { AlertCircle } from "lucide-react";

const Input = forwardRef(
  (
    {
      label,
      error,
      helper,
      className = "",
      leftIcon: LeftIcon,
      rightIcon: RightIcon,
      ...props
    },
    ref
  ) => {
    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label className="text-sm font-medium text-gray-700">
            {label}
          </label>
        )}
        <div className="relative">
          {LeftIcon && (
            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
              <LeftIcon size={18} />
            </div>
          )}
          <input
            ref={ref}
            className={`
              w-full bg-white border-2 rounded-2xl px-4 py-3 text-gray-900
              placeholder:text-gray-400 text-base font-medium
              transition-all duration-200 outline-none
              focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10
              ${error ? "border-red-400 focus:border-red-500 focus:ring-red-500/10" : "border-gray-200"}
              ${LeftIcon ? "pl-11" : ""}
              ${RightIcon ? "pr-11" : ""}
              ${className}
            `}
            {...props}
          />
          {RightIcon && (
            <div className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400">
              <RightIcon size={18} />
            </div>
          )}
        </div>
        {error && (
          <p className="flex items-center gap-1.5 text-sm text-red-500 font-medium">
            <AlertCircle size={14} />
            {error}
          </p>
        )}
        {helper && !error && (
          <p className="text-sm text-gray-500">{helper}</p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
export default Input;
