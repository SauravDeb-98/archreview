export function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    "Compliant": "bg-green-700 text-white",
    "Partially Compliant": "bg-amber-600 text-white",
    "Non-Compliant": "bg-red-700 text-white",
    "Not Applicable": "bg-gray-500 text-white",
    "Insufficient Evidence": "bg-gray-600 text-white",
  };
  return (
    <span className={`inline-block px-2.5 py-0.5 rounded text-xs font-semibold whitespace-nowrap ${colors[status] || "bg-gray-500 text-white"}`}>
      {status}
    </span>
  );
}

export function ReviewStatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    draft: "bg-gray-200 text-gray-700",
    in_review: "bg-blue-100 text-blue-800",
    finalized: "bg-green-100 text-green-800",
  };
  const labels: Record<string, string> = {
    draft: "Draft",
    in_review: "In Review",
    finalized: "Finalized",
  };
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${colors[status] || "bg-gray-200"}`}>
      {labels[status] || status}
    </span>
  );
}
