import { useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { UploadCloud, File as FileIcon, X } from "lucide-react";
import Input from "../../../components/common/Input.jsx";

export default function StepKYC({ data, updateData }) {
  const onDrop = useCallback((acceptedFiles) => {
    updateData({ documents: [...data.documents, ...acceptedFiles] });
  }, [data.documents, updateData]);

  const removeFile = (index) => {
    const newDocs = [...data.documents];
    newDocs.splice(index, 1);
    updateData({ documents: newDocs });
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
      'application/pdf': ['.pdf']
    },
    maxSize: 5242880, // 5MB
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">KYC Verification</h2>
        <p className="text-sm text-gray-500">
          Upload your government ID to get the "Verified" badge. Verified workers get hired 5x faster.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="block text-sm font-medium text-gray-700 ml-1">Document Type</label>
          <select
            name="docType"
            value={data.docType}
            onChange={(e) => updateData({ docType: e.target.value })}
            className="w-full h-[46px] px-4 bg-gray-50 border border-gray-200 rounded-2xl text-gray-900 outline-none focus:bg-white focus:border-orange-500 focus:ring-4 focus:ring-orange-500/10 transition-all duration-200"
          >
            <option value="aadhaar">Aadhaar Card</option>
            <option value="pan">PAN Card</option>
            <option value="voter_id">Voter ID</option>
            <option value="driving_license">Driving License</option>
          </select>
        </div>
        <Input
          label="Document Number"
          name="documentNumber"
          value={data.documentNumber}
          onChange={(e) => updateData({ documentNumber: e.target.value })}
          placeholder="e.g. 1234 5678 9012"
        />
      </div>

      <div className="space-y-2">
        <label className="block text-sm font-medium text-gray-700 ml-1">Upload Scans (Front & Back)</label>
        
        <div
          {...getRootProps()}
          className={`
            border-2 border-dashed rounded-3xl p-8 text-center cursor-pointer transition-all duration-200
            ${isDragActive ? "border-orange-500 bg-orange-50" : "border-gray-300 bg-gray-50 hover:bg-gray-100"}
          `}
        >
          <input {...getInputProps()} />
          <UploadCloud size={40} className={`mx-auto mb-3 ${isDragActive ? "text-orange-500" : "text-gray-400"}`} />
          <p className="text-sm font-medium text-gray-900 mb-1">
            Drag & drop files here, or click to select
          </p>
          <p className="text-xs text-gray-500">
            Supports JPG, PNG, PDF (Max 5MB)
          </p>
        </div>

        {/* File Preview */}
        {data.documents.length > 0 && (
          <div className="mt-4 space-y-2">
            {data.documents.map((file, idx) => (
              <div key={idx} className="flex items-center justify-between p-3 bg-white border border-gray-200 rounded-xl shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
                    <FileIcon size={20} className="text-orange-600" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-900 truncate max-w-[200px]">{file.name}</p>
                    <p className="text-xs text-gray-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeFile(idx)}
                  className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-8 bg-orange-50 border border-orange-100 rounded-2xl p-4 flex gap-3">
        <div className="text-orange-500 mt-0.5">🔒</div>
        <p className="text-sm text-orange-800 leading-relaxed">
          Your documents are securely encrypted and only used for identity verification. We never share your personal data with third parties.
        </p>
      </div>
    </div>
  );
}
