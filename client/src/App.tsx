import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, useNavigate } from 'react-router-dom';
import { LanguageProvider } from './contexts/LanguageContext';
import { Sidebar } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { GoldenDemoModal } from './components/common/GoldenDemoModal';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentWorkflowPage } from './pages/DocumentWorkflowPage';
import { DocumentsListPage } from './pages/DocumentsListPage';
import { AuditLogPage } from './pages/AuditLogPage';
import { PayGuardPage } from './pages/PayGuardPage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { api } from './services/api';

const AppContent: React.FC = () => {
  const navigate = useNavigate();
  const [isDemoOpen, setIsDemoOpen] = useState(false);
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);

  const handleLaunchDemo = async (scenario: 'SCENARIO_A' | 'SCENARIO_B' | 'SCENARIO_C', mode: 'REPLAY' | 'LIVE') => {
    setIsLoadingDemo(true);
    try {
      const doc = await api.launchDemoScenario(scenario);
      setIsDemoOpen(false);
      navigate(`/documents/${doc.id}`);
    } catch (err: any) {
      alert(`Lỗi khởi động kịch bản: ${err.message}`);
    } finally {
      setIsLoadingDemo(false);
    }
  };

  const handleResetDemo = async () => {
    if (confirm('Bạn có chắc chắn muốn làm mới toàn bộ dữ liệu kiểm thử về trạng thái ban đầu?')) {
      try {
        await api.resetDemo();
        window.location.href = '/';
      } catch (err: any) {
        alert(err.message);
      }
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50">
      {/* Left Navigation Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Topbar 
          onOpenDemoModal={() => setIsDemoOpen(true)}
          onResetDemo={handleResetDemo}
        />

        <main className="flex-1 overflow-y-auto bg-slate-50">
          <Routes>
            <Route path="/" element={<DashboardPage onOpenDemo={() => setIsDemoOpen(true)} />} />
            <Route path="/documents" element={<DocumentsListPage />} />
            <Route path="/documents/upload" element={<DocumentWorkflowPage />} />
            <Route path="/documents/:id" element={<DocumentWorkflowPage />} />
            <Route path="/risk-analysis" element={<DocumentsListPage />} />
            <Route path="/actions" element={<DocumentsListPage />} />
            <Route path="/audit-log" element={<AuditLogPage />} />
            <Route path="/integrations" element={<IntegrationsPage />} />
            <Route path="/settings" element={<IntegrationsPage />} />
          </Routes>
        </main>
      </div>

      {/* Global 90s Golden Demo Modal */}
      <GoldenDemoModal
        isOpen={isDemoOpen}
        onClose={() => setIsDemoOpen(false)}
        onLaunch={handleLaunchDemo}
        isLoading={isLoadingDemo}
      />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <LanguageProvider>
      <BrowserRouter>
        <Routes><Route path="/payguard" element={<PayGuardPage />} /><Route path="*" element={<AppContent />} /></Routes>
      </BrowserRouter>
    </LanguageProvider>
  );
};

export default App;
