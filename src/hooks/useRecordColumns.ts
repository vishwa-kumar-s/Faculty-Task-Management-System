import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export interface ColumnConfig {
  id?: string;
  key: string;
  label: string;
  category: 'assignments' | 'internals';
  type: 'boolean' | 'number' | 'checkbox_number';
  maxMarks?: number | null;
  sortOrder?: number;
  isDefault?: boolean;
  editable: boolean;
  deletable: boolean;
}

interface DbColumnDefinition {
  id: string;
  key: string;
  label: string;
  category: string;
  column_type: string;
  max_marks: number | null;
  sort_order: number;
  is_default: boolean;
}

interface UseRecordColumnsReturn {
  assignmentColumns: ColumnConfig[];
  internalColumns: ColumnConfig[];
  loading: boolean;
  addColumn: (column: { key: string; label: string; category: 'assignments' | 'internals'; type: 'boolean' | 'number' | 'checkbox_number'; maxMarks?: number }) => Promise<boolean>;
  updateColumn: (id: string, updates: { label?: string; maxMarks?: number }) => Promise<boolean>;
  deleteColumn: (id: string) => Promise<boolean>;
  refreshColumns: () => Promise<void>;
}

// Default columns fallback when table doesn't exist
const defaultAssignmentColumns: ColumnConfig[] = [
  { key: 'assignment_1', label: 'Assignment 1', category: 'assignments', type: 'checkbox_number', maxMarks: 50, editable: true, deletable: true, sortOrder: 1, isDefault: true },
  { key: 'assignment_2', label: 'Assignment 2', category: 'assignments', type: 'checkbox_number', maxMarks: 50, editable: true, deletable: true, sortOrder: 2, isDefault: true },
  { key: 'assignment_3', label: 'Assignment 3', category: 'assignments', type: 'checkbox_number', maxMarks: 50, editable: true, deletable: true, sortOrder: 3, isDefault: true },
  { key: 'assignment_4', label: 'Assignment 4', category: 'assignments', type: 'checkbox_number', maxMarks: 50, editable: true, deletable: true, sortOrder: 4, isDefault: true },
  { key: 'seminar_1', label: 'Seminar 1', category: 'assignments', type: 'checkbox_number', maxMarks: 50, editable: true, deletable: true, sortOrder: 5, isDefault: true },
  { key: 'seminar_2', label: 'Seminar 2', category: 'assignments', type: 'checkbox_number', maxMarks: 50, editable: true, deletable: true, sortOrder: 6, isDefault: true },
  { key: 'seminar_3', label: 'Seminar 3', category: 'assignments', type: 'checkbox_number', maxMarks: 50, editable: true, deletable: true, sortOrder: 7, isDefault: true },
];

// Helper: map frontend type to DB-compatible column_type
function toDbColumnType(type: 'boolean' | 'number' | 'checkbox_number'): string {
  // DB check constraint only allows 'boolean' and 'number'
  // We store checkbox_number as 'boolean' and use max_marks presence to distinguish
  return type === 'checkbox_number' ? 'boolean' : type;
}

// Helper: reconstruct frontend type from DB row
function fromDbColumnType(dbType: string, maxMarks: number | null): 'boolean' | 'number' | 'checkbox_number' {
  if (dbType === 'boolean' && maxMarks !== null && maxMarks > 0) {
    return 'checkbox_number';
  }
  return dbType as 'boolean' | 'number';
}

const defaultInternalColumns: ColumnConfig[] = [
  { key: 'internal_1_marks', label: 'Internal 1', category: 'internals', type: 'number', maxMarks: 50, editable: true, deletable: true, sortOrder: 1, isDefault: true },
  { key: 'internal_2_marks', label: 'Internal 2', category: 'internals', type: 'number', maxMarks: 50, editable: true, deletable: true, sortOrder: 2, isDefault: true },
  { key: 'internal_3_marks', label: 'Internal 3', category: 'internals', type: 'number', maxMarks: 50, editable: true, deletable: true, sortOrder: 3, isDefault: true },
];

export function useRecordColumns(): UseRecordColumnsReturn {
  const [assignmentColumns, setAssignmentColumns] = useState<ColumnConfig[]>(defaultAssignmentColumns);
  const [internalColumns, setInternalColumns] = useState<ColumnConfig[]>(defaultInternalColumns);
  const [loading, setLoading] = useState(true);
  const [tableExists, setTableExists] = useState(false);
  const { toast } = useToast();

  const fetchColumns = useCallback(async () => {
    setLoading(true);
    try {
      // Try to fetch from the table - use any to bypass TypeScript since table may not exist in types
      const { data, error } = await (supabase as any)
        .from('record_column_definitions')
        .select('*')
        .order('sort_order', { ascending: true });

      if (error) {
        // Table doesn't exist or other error - use defaults
        console.log('Using default columns (table may not exist):', error.message);
        setTableExists(false);
        setAssignmentColumns(defaultAssignmentColumns);
        setInternalColumns(defaultInternalColumns);
        return;
      }

      setTableExists(true);
      
      if (!data || data.length === 0) {
        // Table exists but is empty - use defaults
        setAssignmentColumns(defaultAssignmentColumns);
        setInternalColumns(defaultInternalColumns);
        return;
      }

      const columns: ColumnConfig[] = (data as DbColumnDefinition[]).map(col => ({
        id: col.id,
        key: col.key,
        label: col.label,
        category: col.category as 'assignments' | 'internals',
        type: fromDbColumnType(col.column_type, col.max_marks),
        maxMarks: col.max_marks,
        sortOrder: col.sort_order,
        isDefault: col.is_default,
        editable: true,
        deletable: true,
      }));

      setAssignmentColumns(columns.filter(c => c.category === 'assignments'));
      setInternalColumns(columns.filter(c => c.category === 'internals'));
    } catch (error: any) {
      console.error('Error fetching columns:', error);
      setTableExists(false);
      setAssignmentColumns(defaultAssignmentColumns);
      setInternalColumns(defaultInternalColumns);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchColumns();
  }, [fetchColumns]);

  const addColumn = async (column: { key: string; label: string; category: 'assignments' | 'internals'; type: 'boolean' | 'number' | 'checkbox_number'; maxMarks?: number }): Promise<boolean> => {
    if (!tableExists) {
      toast({
        title: 'Info',
        description: 'Column management requires database setup. Column added locally only.',
        variant: 'default',
      });
      // Add locally for now
      const newCol: ColumnConfig = {
        key: column.key,
        label: column.label,
        category: column.category,
        type: column.type,
        maxMarks: column.maxMarks,
        editable: true,
        deletable: true,
        sortOrder: (column.category === 'assignments' ? assignmentColumns.length : internalColumns.length) + 1,
      };
      if (column.category === 'assignments') {
        setAssignmentColumns([...assignmentColumns, newCol]);
      } else {
        setInternalColumns([...internalColumns, newCol]);
      }
      return true;
    }

    try {
      const currentColumns = column.category === 'assignments' ? assignmentColumns : internalColumns;
      const maxSortOrder = Math.max(...currentColumns.map(c => c.sortOrder || 0), 0);

      const { error } = await (supabase as any)
        .from('record_column_definitions')
        .insert({
          key: column.key,
          label: column.label,
          category: column.category,
          column_type: toDbColumnType(column.type),
          max_marks: column.maxMarks || null,
          sort_order: maxSortOrder + 1,
          is_default: false,
        });

      if (error) throw error;

      toast({
        title: 'Success',
        description: `Column "${column.label}" added successfully`,
      });

      await fetchColumns();
      return true;
    } catch (error: any) {
      console.error('Error adding column:', error);
      toast({
        title: 'Error',
        description: error.message?.includes('duplicate') 
          ? 'A column with this key already exists' 
          : 'Failed to add column',
        variant: 'destructive',
      });
      return false;
    }
  };

  const updateColumn = async (id: string, updates: { label?: string; maxMarks?: number }): Promise<boolean> => {
    if (!tableExists) {
      toast({
        title: 'Info',
        description: 'Column management requires database setup.',
        variant: 'default',
      });
      return false;
    }

    try {
      const updateData: Record<string, any> = {};
      if (updates.label !== undefined) updateData.label = updates.label;
      if (updates.maxMarks !== undefined) updateData.max_marks = updates.maxMarks;

      const { error } = await (supabase as any)
        .from('record_column_definitions')
        .update(updateData)
        .eq('id', id);

      if (error) throw error;

      toast({
        title: 'Success',
        description: 'Column updated successfully',
      });

      await fetchColumns();
      return true;
    } catch (error: any) {
      console.error('Error updating column:', error);
      toast({
        title: 'Error',
        description: 'Failed to update column',
        variant: 'destructive',
      });
      return false;
    }
  };

  const deleteColumn = async (id: string): Promise<boolean> => {
    if (!tableExists) {
      toast({
        title: 'Info',
        description: 'Column management requires database setup.',
        variant: 'default',
      });
      return false;
    }

    try {
      const { error } = await (supabase as any)
        .from('record_column_definitions')
        .delete()
        .eq('id', id);

      if (error) throw error;

      toast({
        title: 'Success',
        description: 'Column deleted successfully',
      });

      await fetchColumns();
      return true;
    } catch (error: any) {
      console.error('Error deleting column:', error);
      toast({
        title: 'Error',
        description: 'Failed to delete column',
        variant: 'destructive',
      });
      return false;
    }
  };

  return {
    assignmentColumns,
    internalColumns,
    loading,
    addColumn,
    updateColumn,
    deleteColumn,
    refreshColumns: fetchColumns,
  };
}
