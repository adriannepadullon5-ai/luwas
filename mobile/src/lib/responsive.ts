import { useWindowDimensions } from 'react-native';
import { layout } from '../theme';

/** Width breakpoints shared by the app shell and the screens. */
export const breakpoints = {
  /** Very narrow phones. Tighten gutters and stack rows that can overflow. */
  compact: 380,
  /** Tablets and small browser windows can use two columns. */
  tablet: 768,
  /** Wide desktop windows get the widest shell and roomier gutters. */
  desktop: 1024,
};

/**
 * One responsive description of the current window. Screens use `isWide` to switch
 * from the phone stack to columns, and `content()` to keep readable line lengths
 * and consistent gutters on every screen size.
 */
export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const isCompact = width < breakpoints.compact;
  const isTablet = width >= breakpoints.tablet && width < breakpoints.desktop;
  const isDesktop = width >= breakpoints.desktop;
  const isWide = width >= breakpoints.tablet;
  const gutter = isCompact ? 14 : isWide ? 28 : 20;

  return {
    width,
    height,
    isCompact,
    isTablet,
    isDesktop,
    isWide,
    gutter,
    /** Width of the app frame on wide screens; phones stay edge-to-edge. */
    shellWidth: isDesktop
      ? layout.desktopMaxWidth
      : isTablet
        ? layout.tabletMaxWidth
        : undefined,
    /** Content container style: centered, capped at `maxWidth`, responsive gutters. */
    content: (maxWidth = 1120) =>
      ({
        width: '100%',
        maxWidth,
        alignSelf: 'center',
        paddingHorizontal: gutter,
      }) as const,
  };
}
