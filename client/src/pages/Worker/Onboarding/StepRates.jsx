export default function StepRates({ data, updateData }) {
  const handleChange = (e) => {
    updateData({ [e.target.name]: Number(e.target.value) });
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-gray-900 mb-2">Experience & Service Rates</h2>
      
      <p className="text-sm text-gray-500 mb-6">
        Set your experience and expected earnings. Nearby employers will see these rates when hiring you.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="space-y-1">
          <label className="block text-sm font-medium text-gray-700 ml-1">Experience (Years)</label>
          <input
            type="number"
            min="0"
            max="60"
            name="experienceYears"
            value={data.experienceYears ?? ""}
            onChange={handleChange}
            placeholder="e.g. 3"
            className="w-full h-[46px] px-4 bg-gray-50 border border-gray-200 rounded-2xl text-gray-900 outline-none focus:bg-white focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 transition-all duration-200"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-sm font-medium text-gray-700 ml-1">Hourly Rate (₹)</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-medium">₹</span>
            <input
              type="number"
              min="0"
              name="hourlyRate"
              value={data.hourlyRate || ""}
              onChange={handleChange}
              placeholder="e.g. 250"
              className="w-full h-[46px] pl-8 pr-4 bg-gray-50 border border-gray-200 rounded-2xl text-gray-900 outline-none focus:bg-white focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 transition-all duration-200"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-sm font-medium text-gray-700 ml-1">Daily Rate (₹) *</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-medium">₹</span>
            <input
              type="number"
              min="0"
              name="dailyRate"
              value={data.dailyRate || ""}
              onChange={handleChange}
              placeholder="e.g. 800"
              className="w-full h-[46px] pl-8 pr-4 bg-gray-50 border border-gray-200 rounded-2xl text-gray-900 outline-none focus:bg-white focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 transition-all duration-200"
            />
          </div>
        </div>
      </div>

      <div className="mt-8 bg-amber-50 border border-amber-200 rounded-2xl p-4 flex gap-3">
        <div className="text-amber-600 mt-0.5 font-bold">Tip</div>
        <p className="text-sm text-amber-900 leading-relaxed">
          Clear hourly and daily rates plus accurate years of experience boost your match ranking for instant bookings.
        </p>
      </div>
    </div>
  );
}
