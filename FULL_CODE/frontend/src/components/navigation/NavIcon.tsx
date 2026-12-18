import React from 'react';
import {
  AlertTriangle,
  BotMessageSquare,
  ClipboardList,
  Home,
  LayoutDashboard,
  MapPinned,
  MoreHorizontal,
  Pill,
  UserCog,
} from 'lucide-react';
import { RoleNavItem } from '../../roles/roleRegistry';

export const NavIcon: React.FC<{ iconKey: RoleNavItem['iconKey']; size?: number }> = ({
  iconKey,
  size = 20,
}) => {
  switch (iconKey) {
    case 'overview':
      return <LayoutDashboard size={size} strokeWidth={1.75} />;
    case 'visits':
      return <ClipboardList size={size} strokeWidth={1.75} />;
    case 'households':
      return <Home size={size} strokeWidth={1.75} />;
    case 'maps':
      return <MapPinned size={size} strokeWidth={1.75} />;
    case 'ai':
      return <BotMessageSquare size={size} strokeWidth={1.75} />;
    case 'medicine':
      return <Pill size={size} strokeWidth={1.75} />;
    case 'alerts':
      return <AlertTriangle size={size} strokeWidth={1.75} />;
    case 'more':
      return <MoreHorizontal size={size} strokeWidth={1.75} />;
    case 'profile':
      return <UserCog size={size} strokeWidth={1.75} />;
  }
};
