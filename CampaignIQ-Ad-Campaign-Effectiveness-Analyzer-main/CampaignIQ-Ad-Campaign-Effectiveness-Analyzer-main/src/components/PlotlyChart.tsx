import React, { useEffect, useRef } from 'react';
import Plotly from 'plotly.js-dist-min';

export type ChartTrace = Plotly.Data;

interface PlotlyChartProps {
  data: Plotly.Data[];
  layout?: Partial<Plotly.Layout>;
  config?: Partial<Plotly.Config>;
  className?: string;
  height?: number;
}

export const PlotlyChart: React.FC<PlotlyChartProps> = ({
  data,
  layout = {},
  config = {},
  className = '',
  height = 340,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const mergedLayout: Partial<Plotly.Layout> = {
      autosize: true,
      height,
      margin: { l: 56, r: 24, t: 32, b: 48 },
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: '#ffffff',
      font: {
        family: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
        size: 12,
        color: '#334155',
      },
      xaxis: {
        gridcolor: '#f1f5f9',
        linecolor: '#e2e8f0',
        zerolinecolor: '#e2e8f0',
        ...layout.xaxis,
      },
      yaxis: {
        gridcolor: '#f1f5f9',
        linecolor: '#e2e8f0',
        zerolinecolor: '#cbd5e1',
        ...layout.yaxis,
      },
      legend: {
        orientation: 'h',
        yanchor: 'bottom',
        y: 1.02,
        xanchor: 'left',
        x: 0,
        font: { size: 11 },
        ...layout.legend,
      },
      ...layout,
    };

    const mergedConfig: Partial<Plotly.Config> = {
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['lasso2d', 'select2d', 'autoScale2d'],
      ...config,
    };

    Plotly.react(el, data as Plotly.Data[], mergedLayout, mergedConfig);

    const observer = new ResizeObserver(() => {
      if (el) {
        Plotly.Plots.resize(el);
      }
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [data, layout, config, height]);

  useEffect(() => {
    const el = containerRef.current;
    return () => {
      if (el) {
        Plotly.purge(el);
      }
    };
  }, []);

  return <div ref={containerRef} className={`w-full ${className}`} style={{ minHeight: height }} />;
};
