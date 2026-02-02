import React from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';

const StatsCard = ({ title, value, change, changeType, icon: Icon, color }) => {
  const getColorClasses = (color) => {
    switch (color) {
      case 'blue':
        return {
          bg: 'bg-blue-500',
          lightBg: 'bg-blue-100 dark:bg-blue-500/20',
          text: 'text-blue-600 dark:text-blue-400'
        };
      case 'green':
        return {
          bg: 'bg-green-500',
          lightBg: 'bg-green-100 dark:bg-green-500/20',
          text: 'text-green-600 dark:text-green-400'
        };
      case 'yellow':
        return {
          bg: 'bg-yellow-500',
          lightBg: 'bg-yellow-100 dark:bg-yellow-500/20',
          text: 'text-yellow-600 dark:text-yellow-400'
        };
      case 'purple':
        return {
          bg: 'bg-purple-500',
          lightBg: 'bg-purple-100 dark:bg-purple-500/20',
          text: 'text-purple-600 dark:text-purple-400'
        };
      case 'red':
        return {
          bg: 'bg-red-500',
          lightBg: 'bg-red-100 dark:bg-red-500/20',
          text: 'text-red-600 dark:text-red-400'
        };
      default:
        return {
          bg: 'bg-gray-500',
          lightBg: 'bg-gray-100 dark:bg-gray-500/20',
          text: 'text-gray-600 dark:text-gray-400'
        };
    }
  };

  const colorClasses = getColorClasses(color);

  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm hover:shadow-md transition-shadow">
      <div className="p-5">
        <div className="flex items-start justify-between">
          <div className={`p-2.5 rounded-xl ${colorClasses.lightBg}`}>
            <Icon className={`w-6 h-6 ${colorClasses.text}`} />
          </div>

          {change && (
            <div
              className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold border ${
                changeType === 'positive'
                  ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-500/10 dark:text-green-400 dark:border-green-500/30'
                  : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/30'
              }`}
            >
              {changeType === 'positive' ? (
                <ArrowUp className="w-3.5 h-3.5 mr-1" />
              ) : (
                <ArrowDown className="w-3.5 h-3.5 mr-1" />
              )}
              {change}
            </div>
          )}
        </div>

        <div className="mt-4">
          <div className="text-sm font-medium text-gray-500 dark:text-gray-400">{title}</div>
          <div className="mt-1 text-2xl font-semibold text-gray-900 dark:text-white tracking-tight">{value}</div>
        </div>
      </div>
    </div>
  );
};

export default StatsCard;
