import { useState } from 'react';
import { Layout } from './components/Layout';
import { CampaignProvider } from './context/CampaignContext';
import { AboutPage } from './pages/AboutPage';
import { CampaignComparisonPage } from './pages/CampaignComparisonPage';
import { DatasetPage } from './pages/DatasetPage';
import { EdaPage } from './pages/EdaPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReportsPage } from './pages/ReportsPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { StatisticalAnalysisPage } from './pages/StatisticalAnalysisPage';
import { PageId } from './types/campaign';

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');

  const renderPage = () => {
    switch (activePage) {
      case 'overview':
        return <OverviewPage onNavigateToDataset={() => setActivePage('dataset')} />;
      case 'dataset':
        return <DatasetPage />;
      case 'eda':
        return <EdaPage />;
      case 'statistics':
        return <StatisticalAnalysisPage />;
      case 'comparison':
        return <CampaignComparisonPage />;
      case 'simulator':
        return <SimulatorPage />;
      case 'reports':
        return <ReportsPage />;
      case 'about':
        return <AboutPage />;
      default:
        return <OverviewPage onNavigateToDataset={() => setActivePage('dataset')} />;
    }
  };

  return (
    <CampaignProvider>
      <Layout activePage={activePage} onNavigate={setActivePage}>
        {renderPage()}
      </Layout>
    </CampaignProvider>
  );
}
