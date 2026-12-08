import { Arc, Ellipse, Line, Rect, RegularPolygon } from 'react-konva'
import type {
  ComponentCreateGeometry,
  ComponentCreateTool,
} from './component-create-mode'

export function CreateGeometryPreview({
  tool,
  geometry,
  artboardScale,
  selectionColor,
}: {
  tool: ComponentCreateTool
  geometry: ComponentCreateGeometry
  artboardScale: number
  selectionColor: string
}) {
  const strokeWidth = 1 / artboardScale
  const dash = [5 / artboardScale, 4 / artboardScale]

  if (tool.primitive === 'line') {
    return (
      <Line
        x={geometry.x}
        y={geometry.y}
        rotation={geometry.rotation}
        points={[0, geometry.height / 2, geometry.width, geometry.height / 2]}
        stroke={selectionColor}
        strokeWidth={strokeWidth}
        dash={dash}
        listening={false}
        perfectDrawEnabled={false}
      />
    )
  }

  if (tool.primitive === 'ellipse') {
    return (
      <Ellipse
        x={geometry.x + geometry.width / 2}
        y={geometry.y + geometry.height / 2}
        radiusX={geometry.width / 2}
        radiusY={geometry.height / 2}
        stroke={selectionColor}
        strokeWidth={strokeWidth}
        dash={dash}
        listening={false}
        perfectDrawEnabled={false}
      />
    )
  }

  if (tool.primitive === 'polygon') {
    return (
      <RegularPolygon
        x={geometry.x + geometry.width / 2}
        y={geometry.y + geometry.height / 2}
        sides={tool.initialSides ?? 3}
        radius={Math.min(geometry.width, geometry.height) / 2}
        stroke={selectionColor}
        strokeWidth={strokeWidth}
        dash={dash}
        listening={false}
        perfectDrawEnabled={false}
      />
    )
  }

  if (tool.primitive === 'arc') {
    const outerRadius = Math.min(geometry.width, geometry.height) / 2
    const innerRadius = outerRadius * (tool.initialInnerRadiusRatio ?? 0)
    return (
      <Arc
        x={geometry.x + geometry.width / 2}
        y={geometry.y + geometry.height / 2}
        innerRadius={innerRadius}
        outerRadius={outerRadius}
        angle={tool.initialAngle ?? 270}
        stroke={selectionColor}
        strokeWidth={strokeWidth}
        dash={dash}
        listening={false}
        perfectDrawEnabled={false}
      />
    )
  }

  return (
    <Rect
      x={geometry.x}
      y={geometry.y}
      width={geometry.width}
      height={geometry.height}
      cornerRadius={tool.initialStyle?.cornerRadius}
      stroke={selectionColor}
      strokeWidth={strokeWidth}
      dash={dash}
      listening={false}
      perfectDrawEnabled={false}
    />
  )
}
