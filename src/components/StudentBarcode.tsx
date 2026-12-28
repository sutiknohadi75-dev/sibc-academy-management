import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface StudentBarcodeProps {
  value: string;
  height?: number;
  width?: number;
  fontSize?: number;
  displayValue?: boolean;
  className?: string;
}

export const StudentBarcode: React.FC<StudentBarcodeProps> = ({
  value,
  height = 38,
  width = 1.6,
  fontSize = 11,
  displayValue = true,
  className = '',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        lineColor: '#142157',
        background: 'transparent',
        width,
        height,
        displayValue,
        fontSize,
        font: 'JetBrains Mono, monospace',
        textMargin: 3,
        margin: 0,
      });
    } catch {
      // Fallback handled silently if invalid characters are passed
    }
  }, [value, height, width, fontSize, displayValue]);

  return (
    <svg
      ref={svgRef}
      aria-label={`Barcode ID ${value}`}
      className={`max-w-full ${className}`}
    />
  );
};
