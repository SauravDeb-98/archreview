import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import ReviewWizard from "./pages/ReviewWizard";
import ReviewResults from "./pages/ReviewResults";

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-50">
        <header className="bg-[#1E3A5F] text-white px-6 py-3 flex items-center gap-3 shadow-md">
          <a href="/" className="flex items-center gap-2 hover:opacity-90">
            <svg viewBox="0 0 28 28" className="w-7 h-7" fill="none">
              <rect x="2" y="6" width="24" height="16" rx="3" stroke="currentColor" strokeWidth="2"/>
              <path d="M7 14h14M7 18h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              <circle cx="21" cy="9" r="5" fill="#2563EB" stroke="#1E3A5F" strokeWidth="2"/>
              <path d="M19.5 9l1 1 2-2" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <span className="text-lg font-bold tracking-tight">ArchReview</span>
          </a>
          <span className="text-sm text-blue-200 ml-1">Architecture Review Platform</span>
        </header>
        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/review/:id" element={<ReviewWizard />} />
            <Route path="/review/:id/results" element={<ReviewResults />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
