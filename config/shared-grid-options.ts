import { AG_GRID_LOCALE_CN } from '@ag-grid-community/locale';
import { type GridOptions, themeQuartz } from 'ag-grid-community';
import GridLoading from '~/components/grid/Loading.vue';
import GridNoRows from '~/components/grid/NoRows.vue';
import { palette, tokens } from '~/utils/theme-tokens';

const GRID_FONT = tokens.fontFamily;

// 创建自定义的中文本地化，覆盖 columns 键
const customLocaleText = {
  ...AG_GRID_LOCALE_CN,
  columns: '配置字段',
};

/**
 * Grid表格公共配置
 */
export function createSharedGridOptions(hasAgGridEnterprise = false): GridOptions {
  return {
    localeText: customLocaleText,
    ...(hasAgGridEnterprise
      ? {
          rowNumbers: {
            resizable: true,
            minWidth: 80,
            maxWidth: 120,
          },
        }
      : {}),
    loadingOverlayComponent: GridLoading,
    noRowsOverlayComponent: GridNoRows,
    ...(hasAgGridEnterprise
      ? {
          sideBar: {
            toolPanels: [
              {
                id: 'columns',
                labelDefault: 'Columns',
                labelKey: 'columns',
                iconKey: 'columns',
                toolPanel: 'agColumnsToolPanel',
                minWidth: 225,
                maxWidth: 225,
                width: 225,
                toolPanelParams: {
                  suppressRowGroups: true,
                  suppressValues: true,
                  suppressPivotMode: true,
                },
              },
            ],
            position: 'right',
          },
        }
      : {}),
    enableCellTextSelection: true,
    tooltipShowDelay: 0,
    tooltipShowMode: 'whenTruncated',
    suppressContextMenu: true,
    defaultColDef: {
      sortable: true,
      filter: true,
      flex: 1,
      enableCellChangeFlash: false,
      suppressHeaderMenuButton: true,
      suppressHeaderContextMenu: true,
      ...(hasAgGridEnterprise
        ? {
            enableValue: true,
            enableRowGroup: true,
          }
        : {}),
    },
    selectionColumnDef: {
      sortable: true,
      width: 80,
      pinned: 'left',
    },
    rowSelection: {
      mode: 'multiRow',
      headerCheckbox: true,
      selectAll: 'filtered',
    },
    theme: themeQuartz.withParams({
      backgroundColor: tokens.bg,
      foregroundColor: tokens.text,
      borderColor: tokens.border,
      rowBorder: true,
      columnBorder: true,
      headerBackgroundColor: tokens.bgElevated,
      headerTextColor: tokens.text,
      headerFontWeight: 600,
      oddRowBackgroundColor: tokens.bgSubtle,
      selectedRowBackgroundColor: palette.primary[50],
      sidePanelBorder: true,
      fontFamily: GRID_FONT,
      headerFontFamily: GRID_FONT,
      fontSize: 13,
      borderRadius: 8,
      headerVerticalPadding: 10,
      headerColumnBorder: true,
      cellHorizontalPadding: 14,
      focusedCellStyle: 'border',
      focusFillColor: palette.primary[100],
      rangeSelectionBorderColor: palette.primary[600],
      rangeSelectionBorderStrokeWidth: 1,
      rangeSelectionFillColor: palette.primary[50],
    }),
  };
}

export const sharedGridOptions = createSharedGridOptions(Boolean(import.meta.env.NUXT_AGGRID_LICENSE));
