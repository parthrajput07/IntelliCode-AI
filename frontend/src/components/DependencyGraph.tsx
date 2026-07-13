import React, { useMemo } from 'react';
import { ReactFlow, Controls, Background, Position } from '@xyflow/react';
import type { Node, Edge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Folder, FileCode, Network } from 'lucide-react';

interface DependencyGraphProps {
  files: Array<{ name: string; path: string; size: number }>;
}

export const DependencyGraph: React.FC<DependencyGraphProps> = ({ files }) => {
  // Generate nodes and edges from the file list
  const { nodes, edges } = useMemo(() => {
    const generatedNodes: Node[] = [];
    const generatedEdges: Edge[] = [];

    if (!files || files.length === 0) {
      return { nodes: [], edges: [] };
    }

    // Parse files into directories and leaf files
    const directories = new Set<string>();
    const fileEntries = files.slice(0, 30); // Limit to 30 elements to prevent UI clutter

    fileEntries.forEach((file) => {
      const parts = file.path.split('/');
      if (parts.length > 1) {
        // Collect parent directories
        for (let i = 0; i < parts.length - 1; i++) {
          directories.add(parts.slice(0, i + 1).join('/'));
        }
      }
    });

    const dirList = Array.from(directories);
    
    // Layout variables
    const xSpacing = 260;
    const ySpacing = 90;
    
    // Map to keep track of y positions in columns to stack them nicely
    const colCounts: Record<number, number> = {};

    const getPosition = (depth: number) => {
      if (colCounts[depth] === undefined) {
        colCounts[depth] = 0;
      }
      const index = colCounts[depth];
      colCounts[depth] += 1;
      return {
        x: depth * xSpacing + 50,
        y: index * ySpacing + 50
      };
    };

    // 1. Create Directory Nodes
    const dirNodeMap: Record<string, string> = {};
    dirList.sort((a, b) => a.split('/').length - b.split('/').length).forEach((dirPath) => {
      const parts = dirPath.split('/');
      const name = parts[parts.length - 1];
      const depth = parts.length - 1; // root directories start at depth 0
      const id = `dir-${dirPath}`;
      dirNodeMap[dirPath] = id;
      
      const pos = getPosition(depth);
      
      generatedNodes.push({
        id,
        type: 'default',
        position: pos,
        data: {
          label: (
            <div className="flex items-center space-x-2 px-3 py-1.5 rounded-lg border border-neon-purple/40 bg-dark-card/90 text-white font-medium text-xs font-mono shadow-glow-purple">
              <Folder size={14} className="text-neon-purple" />
              <span>{name}</span>
            </div>
          )
        },
        style: { background: 'none', border: 'none', padding: 0, width: 'auto' },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
      });

      // Connect directories to parent directories
      if (parts.length > 1) {
        const parentPath = parts.slice(0, -1).join('/');
        const parentId = dirNodeMap[parentPath];
        if (parentId) {
          generatedEdges.push({
            id: `edge-${parentId}-${id}`,
            source: parentId,
            target: id,
            animated: true,
            style: { stroke: '#a855f7', strokeWidth: 1.5 },
          });
        }
      }
    });

    // 2. Create File Nodes
    fileEntries.forEach((file) => {
      const parts = file.path.split('/');
      const depth = parts.length;
      const id = `file-${file.path}`;
      const pos = getPosition(depth - 1);

      generatedNodes.push({
        id,
        type: 'default',
        position: pos,
        data: {
          label: (
            <div className="flex flex-col items-start px-3 py-1.5 rounded-lg border border-neon-teal/40 bg-dark-card/90 text-white font-mono text-xs shadow-glow-teal hover:border-neon-teal transition-all">
              <div className="flex items-center space-x-2">
                <FileCode size={14} className="text-neon-teal" />
                <span className="font-semibold">{file.name}</span>
              </div>
              <span className="text-[10px] text-dark-muted mt-0.5">{(file.size / 1024).toFixed(1)} KB</span>
            </div>
          )
        },
        style: { background: 'none', border: 'none', padding: 0, width: 'auto' },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
      });

      // Connect file to its parent directory
      if (parts.length > 1) {
        const parentPath = parts.slice(0, -1).join('/');
        const parentId = dirNodeMap[parentPath];
        if (parentId) {
          generatedEdges.push({
            id: `edge-${parentId}-${id}`,
            source: parentId,
            target: id,
            animated: false,
            style: { stroke: '#06b6d4', strokeWidth: 1.2 },
          });
        }
      }
    });

    return { nodes: generatedNodes, edges: generatedEdges };
  }, [files]);

  return (
    <div className="w-full h-full glass rounded-xl overflow-hidden relative flex flex-col">
      {/* Graph Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-dark-border bg-dark-card/50">
        <div className="flex items-center space-x-2">
          <Network size={16} className="text-neon-purple" />
          <span className="text-sm font-semibold text-white">Repository Dependency Tree</span>
        </div>
        <span className="text-[10px] font-mono text-dark-muted">Click & Drag to explore workspace structure</span>
      </div>

      {/* React Flow Viewer */}
      <div className="flex-1 min-h-0 bg-dark-bg/90">
        {nodes.length > 0 ? (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            fitView
            minZoom={0.5}
            maxZoom={1.5}
          >
            <Controls className="!bg-dark-card !border-dark-border !text-white [&>button]:!border-dark-border [&>button]:hover:!bg-neon-purple/20" />
            <Background color="#1e293b" gap={20} size={1} />
          </ReactFlow>
        ) : (
          <div className="flex flex-col items-center justify-center h-full space-y-2 text-dark-muted">
            <Network size={36} className="text-dark-border animate-pulse" />
            <span className="text-sm font-medium">Select a repository to explore dependency layout</span>
          </div>
        )}
      </div>
    </div>
  );
};
