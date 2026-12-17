import React from 'react';
import {
  AlertTriangle,
  BotMessageSquare,
  ClipboardList,
  Home,
  LayoutDashboard,
  MapPinned,
  UserCog,
} from 'lucide-react';
import { RoleNavItem } from '../../roles/roleRegistry';

export const NavIcon: React.FC<{ iconKey: RoleNavItem['iconKey']; size?: number }> = ({
  iconKey,
  size = 18,
}) => {
  switch (iconKey) {
    case 'overview':
      return <LayoutDashboard size={size} />;
    case 'visits':
      return <ClipboardList size={size} />;
    case 'households':
      return <Home size={size} />;
    case 'maps':
      return <MapPinned size={size} />;
    case 'ai':
      return <BotMessageSquare size={size} />;
    case 'alerts':
      return <AlertTriangle size={size} />;
    case 'profile':
      return <UserCog size={size} />;
  }
};
